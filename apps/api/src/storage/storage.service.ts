import { HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  API_ERROR_CODE,
  FILE_KIND,
  type FileKind,
} from '@toolbox/contracts';
import type { FilePurpose, StoredFile } from '@prisma/client';
import { createHash, randomUUID } from 'node:crypto';
import {
  createReadStream,
  createWriteStream,
  promises as fs,
} from 'node:fs';
import { basename, extname, join, resolve, sep } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { ApiError } from '../common/api-error';
import { PrismaService } from '../prisma/prisma.service';

export type UploadedDiskFile = Express.Multer.File;

const MIME_BY_KIND: Record<FileKind, string> = {
  PDF: 'application/pdf',
  DOCX: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  JPEG: 'image/jpeg',
  PNG: 'image/png',
  WEBP: 'image/webp',
};

const EXTENSION_BY_KIND: Record<FileKind, string> = {
  PDF: '.pdf',
  DOCX: '.docx',
  JPEG: '.jpg',
  PNG: '.png',
  WEBP: '.webp',
};

@Injectable()
export class StorageService {
  private readonly root: string;
  private readonly maxUploadBytes: number;
  private readonly fileTtlHours: number;

  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    this.root = resolve(config.getOrThrow<string>('TOOLBOX_DATA_DIR'));
    this.maxUploadBytes = config.get<number>(
      'MAX_UPLOAD_BYTES',
      20 * 1024 * 1024,
    );
    this.fileTtlHours = config.get<number>('FILE_TTL_HOURS', 24);
  }

  getRoot(): string {
    return this.root;
  }

  getStagingDirectory(): string {
    return join(this.root, 'staging');
  }

  async ensureDirectories(): Promise<void> {
    await fs.mkdir(this.getStagingDirectory(), { recursive: true });
  }

  async storeUploadedFile(
    userId: string,
    file: UploadedDiskFile | undefined,
    purpose: FilePurpose,
    allowedKinds: FileKind[],
  ): Promise<StoredFile> {
    if (!file?.path) {
      throw new ApiError(
        API_ERROR_CODE.INVALID_FILE,
        'File is required',
        HttpStatus.BAD_REQUEST,
      );
    }

    try {
      if (file.size <= 0 || file.size > this.maxUploadBytes) {
        throw new ApiError(
          API_ERROR_CODE.FILE_TOO_LARGE,
          'File size is outside the allowed range',
          HttpStatus.PAYLOAD_TOO_LARGE,
        );
      }
      const kind = await this.detectKind(file.path, file.originalname);
      if (!allowedKinds.includes(kind)) {
        throw new ApiError(
          API_ERROR_CODE.INVALID_FILE,
          'File format is not supported for this operation',
          HttpStatus.BAD_REQUEST,
        );
      }

      const id = randomUUID();
      const extension = EXTENSION_BY_KIND[kind];
      const objectKey = [purpose.toLowerCase(), userId, `${id}${extension}`].join(
        '/',
      );
      const destination = this.resolveObjectKey(objectKey);
      await fs.mkdir(resolve(destination, '..'), { recursive: true });
      await this.moveFile(file.path, destination);
      const sha256 = await this.hashFile(destination);
      const expiresAt = new Date(
        Date.now() +
          (purpose === 'AVATAR' ? 24 * 365 * 10 : this.fileTtlHours) *
            60 *
            60 *
            1000,
      );

      try {
        return await this.prisma.storedFile.create({
          data: {
            id,
            userId,
            objectKey,
            originalName: this.safeDisplayName(file.originalname, extension),
            kind,
            mimeType: MIME_BY_KIND[kind],
            size: BigInt(file.size),
            sha256,
            purpose,
            expiresAt,
          },
        });
      } catch (error) {
        await fs.unlink(destination).catch(() => undefined);
        throw error;
      }
    } finally {
      await fs.unlink(file.path).catch(() => undefined);
    }
  }

  resolveObjectKey(objectKey: string): string {
    const resolvedPath = resolve(this.root, objectKey);
    if (!resolvedPath.startsWith(`${this.root}${sep}`)) {
      throw new Error('Stored object path escaped the data directory');
    }
    return resolvedPath;
  }

  async deleteStoredFile(
    file: Pick<StoredFile, 'id' | 'objectKey'>,
  ): Promise<void> {
    await this.prisma.storedFile.updateMany({
      where: { id: file.id, status: 'READY' },
      data: { status: 'DELETED' },
    });
    await this.removeFileContents(file.objectKey);
  }

  async removeFileContents(objectKey: string): Promise<void> {
    try {
      await fs.unlink(this.resolveObjectKey(objectKey));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
  }

  private safeDisplayName(originalName: string, extension: string): string {
    const cleaned = basename(originalName || `file${extension}`)
      .replace(/[\u0000-\u001f\u007f]/g, '')
      .trim()
      .slice(0, 240);
    return cleaned || `file${extension}`;
  }

  private async detectKind(path: string, originalName: string): Promise<FileKind> {
    const handle = await fs.open(path, 'r');
    const buffer = Buffer.alloc(16);
    try {
      await handle.read(buffer, 0, buffer.length, 0);
    } finally {
      await handle.close();
    }
    const extension = extname(originalName).toLowerCase();
    if (buffer.subarray(0, 5).toString('ascii') === '%PDF-' && extension === '.pdf') {
      return FILE_KIND.PDF;
    }
    if (
      buffer[0] === 0x50 &&
      buffer[1] === 0x4b &&
      buffer[2] === 0x03 &&
      buffer[3] === 0x04 &&
      extension === '.docx'
    ) {
      return FILE_KIND.DOCX;
    }
    if (
      buffer.subarray(0, 8).equals(
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      )
    ) {
      return FILE_KIND.PNG;
    }
    if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
      return FILE_KIND.JPEG;
    }
    if (
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    ) {
      return FILE_KIND.WEBP;
    }
    throw new ApiError(
      API_ERROR_CODE.INVALID_FILE,
      'File content does not match a supported format',
      HttpStatus.BAD_REQUEST,
    );
  }

  private async moveFile(source: string, destination: string): Promise<void> {
    try {
      await fs.rename(source, destination);
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code !== 'EXDEV') throw error;
      await pipeline(createReadStream(source), createWriteStream(destination));
      await fs.unlink(source);
    }
  }

  private async hashFile(path: string): Promise<string> {
    const hash = createHash('sha256');
    await pipeline(createReadStream(path), hash);
    return hash.digest('hex');
  }
}
