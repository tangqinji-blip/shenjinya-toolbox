import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { createReadStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../common/current-user.decorator';
import {
  CreateConversionDto,
  ListConversionsQueryDto,
} from './conversions.dto';
import { ConversionsService } from './conversions.service';

@Controller('conversions')
@UseGuards(JwtAuthGuard)
export class ConversionsController {
  constructor(private readonly conversions: ConversionsService) {}

  @Post()
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() input: CreateConversionDto,
  ) {
    return this.conversions.create(user.userId, input);
  }

  @Get()
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListConversionsQueryDto,
  ) {
    return this.conversions.list(user.userId, query);
  }

  @Get(':id')
  get(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.conversions.get(user.userId, id);
  }

  @Post(':id/retry')
  retry(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.conversions.retry(user.userId, id);
  }

  @Get(':id/outputs/:fileId')
  async download(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Param('fileId') fileId: string,
    @Res() response: Response,
  ) {
    const result = await this.conversions.getDownload(user.userId, id, fileId);
    response.setHeader('Content-Type', result.file.mimeType);
    response.setHeader(
      'Content-Disposition',
      `attachment; filename*=UTF-8''${encodeURIComponent(result.file.originalName)}`,
    );
    await pipeline(createReadStream(result.path), response);
  }
}
