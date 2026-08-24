import { HttpStatus, Injectable } from '@nestjs/common';
import {
  API_ERROR_CODE,
  CONVERSION_TYPE,
  FILE_KIND,
  type ConversionJobDto,
  type ConversionListDto,
  type ConversionType,
  type FileKind,
  type StoredFileDto,
} from '@toolbox/contracts';
import type { StoredFile } from '@prisma/client';
import { ApiError } from '../common/api-error';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { ConversionQueueService } from './conversion-queue.service';
import type { CreateConversionDto, ListConversionsQueryDto } from './conversions.dto';

const INPUT_RULES: Record<
  ConversionType,
  { kinds: FileKind[]; minimum: number; maximum: number }
> = {
  PDF_TO_WORD: { kinds: [FILE_KIND.PDF], minimum: 1, maximum: 1 },
  WORD_TO_PDF: { kinds: [FILE_KIND.DOCX], minimum: 1, maximum: 1 },
  PDF_TO_IMAGES: { kinds: [FILE_KIND.PDF], minimum: 1, maximum: 1 },
  IMAGES_TO_PDF: {
    kinds: [FILE_KIND.JPEG, FILE_KIND.PNG, FILE_KIND.WEBP],
    minimum: 1,
    maximum: 20,
  },
};

@Injectable()
export class ConversionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly queue: ConversionQueueService,
  ) {}

  async create(
    userId: string,
    input: CreateConversionDto,
  ): Promise<ConversionJobDto> {
    const uniqueFileIds = [...new Set(input.sourceFileIds)];
    const rule = INPUT_RULES[input.type];
    if (
      uniqueFileIds.length !== input.sourceFileIds.length ||
      uniqueFileIds.length < rule.minimum ||
      uniqueFileIds.length > rule.maximum
    ) {
      this.throwInvalidConversion();
    }
    const files = await this.prisma.storedFile.findMany({
      where: {
        id: { in: uniqueFileIds },
        userId,
        purpose: 'SOURCE',
        status: 'READY',
        expiresAt: { gt: new Date() },
      },
    });
    if (
      files.length !== uniqueFileIds.length ||
      files.some((file) => !rule.kinds.includes(file.kind)) ||
      files.reduce((total, file) => total + Number(file.size), 0) >
        100 * 1024 * 1024
    ) {
      this.throwInvalidConversion();
    }
    const fileById = new Map(files.map((file) => [file.id, file]));
    const orderedFiles = uniqueFileIds.map((id) => fileById.get(id)!);
    const ttlHours = Number(process.env.FILE_TTL_HOURS || 24);
    const expiresAt = new Date(Date.now() + ttlHours * 60 * 60 * 1000);
    const job = await this.prisma.$transaction(async (transaction) => {
      const extended = await transaction.storedFile.updateMany({
        where: {
          id: { in: uniqueFileIds },
          userId,
          purpose: 'SOURCE',
          status: 'READY',
          expiresAt: { gt: new Date() },
        },
        data: { expiresAt },
      });
      if (extended.count !== uniqueFileIds.length) this.throwInvalidConversion();
      return transaction.conversionJob.create({
        data: {
          userId,
          type: input.type,
          expiresAt,
          inputs: {
            create: orderedFiles.map((file, index) => ({
              fileId: file.id,
              sortOrder: index,
            })),
          },
        },
        include: {
          inputs: { include: { file: true }, orderBy: { sortOrder: 'asc' } },
          outputs: true,
        },
      });
    });
    try {
      await this.queue.enqueue(job.id);
    } catch {
      await this.prisma.conversionJob.update({
        where: { id: job.id },
        data: {
          status: 'FAILED',
          errorCode: API_ERROR_CODE.CONVERSION_FAILED,
          errorMessage: 'Conversion queue is unavailable',
        },
      });
      throw new ApiError(
        API_ERROR_CODE.CONVERSION_FAILED,
        'Conversion queue is unavailable',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }
    return this.present(job);
  }

  async list(
    userId: string,
    query: ListConversionsQueryDto,
  ): Promise<ConversionListDto> {
    const jobs = await this.prisma.conversionJob.findMany({
      where: { userId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: query.limit + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
      include: {
        inputs: { include: { file: true }, orderBy: { sortOrder: 'asc' } },
        outputs: true,
      },
    });
    const hasMore = jobs.length > query.limit;
    const page = hasMore ? jobs.slice(0, query.limit) : jobs;
    return {
      items: page.map((job) => this.present(job)),
      nextCursor: hasMore ? page.at(-1)!.id : null,
    };
  }

  async get(userId: string, jobId: string): Promise<ConversionJobDto> {
    const job = await this.prisma.conversionJob.findFirst({
      where: { id: jobId, userId },
      include: {
        inputs: { include: { file: true }, orderBy: { sortOrder: 'asc' } },
        outputs: true,
      },
    });
    if (!job) this.throwNotFound();
    if (job.expiresAt <= new Date() && job.status === 'SUCCEEDED') {
      const expired = await this.prisma.conversionJob.update({
        where: { id: job.id },
        data: { status: 'EXPIRED' },
        include: {
          inputs: { include: { file: true }, orderBy: { sortOrder: 'asc' } },
          outputs: true,
        },
      });
      return this.present(expired);
    }
    return this.present(job);
  }

  async retry(userId: string, jobId: string): Promise<ConversionJobDto> {
    const job = await this.prisma.conversionJob.findFirst({
      where: {
        id: jobId,
        userId,
        status: 'FAILED',
        expiresAt: { gt: new Date() },
      },
    });
    if (!job) this.throwNotFound();
    const transitioned = await this.prisma.conversionJob.updateMany({
      where: {
        id: job.id,
        userId,
        status: 'FAILED',
        expiresAt: { gt: new Date() },
      },
      data: {
        status: 'QUEUED',
        progress: 0,
        errorCode: null,
        errorMessage: null,
        startedAt: null,
        finishedAt: null,
      },
    });
    if (transitioned.count !== 1) this.throwNotFound();
    try {
      await this.queue.enqueue(job.id);
    } catch {
      await this.prisma.conversionJob.updateMany({
        where: { id: job.id, status: 'QUEUED' },
        data: {
          status: 'FAILED',
          errorCode: API_ERROR_CODE.CONVERSION_FAILED,
          errorMessage: 'Conversion queue is unavailable',
          finishedAt: new Date(),
        },
      });
      throw new ApiError(
        API_ERROR_CODE.CONVERSION_FAILED,
        'Conversion queue is unavailable',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }
    return this.get(userId, job.id);
  }

  async getDownload(userId: string, jobId: string, fileId: string) {
    const file = await this.prisma.storedFile.findFirst({
      where: {
        id: fileId,
        userId,
        outputJobId: jobId,
        purpose: 'OUTPUT',
        status: 'READY',
        expiresAt: { gt: new Date() },
        outputJob: {
          is: {
            userId,
            status: 'SUCCEEDED',
            expiresAt: { gt: new Date() },
          },
        },
      },
    });
    if (!file) {
      throw new ApiError(
        API_ERROR_CODE.FILE_NOT_FOUND,
        'Output file not found or expired',
        HttpStatus.NOT_FOUND,
      );
    }
    return { file, path: this.storage.resolveObjectKey(file.objectKey) };
  }

  private present(job: {
    id: string;
    type: string;
    status: string;
    progress: number;
    errorCode: string | null;
    errorMessage: string | null;
    expiresAt: Date;
    createdAt: Date;
    updatedAt: Date;
    inputs: Array<{ file: StoredFile }>;
    outputs: StoredFile[];
  }): ConversionJobDto {
    return {
      id: job.id,
      type: job.type as ConversionJobDto['type'],
      status: job.status as ConversionJobDto['status'],
      progress: job.progress,
      errorCode: job.errorCode,
      errorMessage: job.errorMessage,
      sourceFiles: job.inputs.map((input) => this.presentFile(input.file)),
      outputs: (job.status === 'SUCCEEDED' ? job.outputs : []).map((file) => ({
        ...this.presentFile(file),
        downloadPath: `/v1/conversions/${job.id}/outputs/${file.id}`,
      })),
      createdAt: job.createdAt.toISOString(),
      updatedAt: job.updatedAt.toISOString(),
      expiresAt: job.expiresAt.toISOString(),
    };
  }

  private presentFile(file: StoredFile): StoredFileDto {
    return {
      id: file.id,
      originalName: file.originalName,
      kind: file.kind,
      mimeType: file.mimeType,
      size: Number(file.size),
      expiresAt: file.expiresAt.toISOString(),
    };
  }

  private throwInvalidConversion(): never {
    throw new ApiError(
      API_ERROR_CODE.INVALID_CONVERSION,
      'Source files do not match the requested conversion',
      HttpStatus.BAD_REQUEST,
    );
  }

  private throwNotFound(): never {
    throw new ApiError(
      API_ERROR_CODE.CONVERSION_NOT_FOUND,
      'Conversion job not found',
      HttpStatus.NOT_FOUND,
    );
  }
}
