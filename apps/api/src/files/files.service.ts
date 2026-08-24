import { HttpStatus, Injectable } from '@nestjs/common';
import { API_ERROR_CODE, FILE_KIND, type StoredFileDto } from '@toolbox/contracts';
import { ApiError } from '../common/api-error';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService, type UploadedDiskFile } from '../storage/storage.service';

@Injectable()
export class FilesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  async upload(userId: string, file?: UploadedDiskFile): Promise<StoredFileDto> {
    const stored = await this.storage.storeUploadedFile(
      userId,
      file,
      'SOURCE',
      [
        FILE_KIND.PDF,
        FILE_KIND.DOCX,
        FILE_KIND.JPEG,
        FILE_KIND.PNG,
        FILE_KIND.WEBP,
      ],
    );
    return {
      id: stored.id,
      originalName: stored.originalName,
      kind: stored.kind,
      mimeType: stored.mimeType,
      size: Number(stored.size),
      expiresAt: stored.expiresAt.toISOString(),
    };
  }

  async getPublicAvatar(fileId: string) {
    const file = await this.prisma.storedFile.findFirst({
      where: {
        id: fileId,
        purpose: 'AVATAR',
        status: 'READY',
        expiresAt: { gt: new Date() },
      },
    });
    if (!file) {
      throw new ApiError(
        API_ERROR_CODE.FILE_NOT_FOUND,
        'File not found',
        HttpStatus.NOT_FOUND,
      );
    }
    return { file, path: this.storage.resolveObjectKey(file.objectKey) };
  }
}
