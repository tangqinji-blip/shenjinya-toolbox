import {
  Controller,
  Get,
  Param,
  Post,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { createReadStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../common/current-user.decorator';
import { uploadMulterOptions } from '../storage/multer-options';
import type { UploadedDiskFile } from '../storage/storage.service';
import { FilesService } from './files.service';

@Controller('files')
export class FilesController {
  constructor(private readonly files: FilesService) {}

  @Post()
  @UseGuards(JwtAuthGuard)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @UseInterceptors(FileInterceptor('file', uploadMulterOptions()))
  upload(
    @CurrentUser() user: AuthenticatedUser,
    @UploadedFile() file?: UploadedDiskFile,
  ) {
    return this.files.upload(user.userId, file);
  }

  @Get('public/:id')
  async publicFile(@Param('id') id: string, @Res() response: Response) {
    const result = await this.files.getPublicAvatar(id);
    response.setHeader('Content-Type', result.file.mimeType);
    response.setHeader('Cache-Control', 'public, max-age=86400');
    await pipeline(createReadStream(result.path), response);
  }
}
