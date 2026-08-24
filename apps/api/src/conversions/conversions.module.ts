import { Module } from '@nestjs/common';
import { ConversionQueueService } from './conversion-queue.service';
import { ConversionsController } from './conversions.controller';
import { ConversionsService } from './conversions.service';

@Module({
  controllers: [ConversionsController],
  providers: [ConversionsService, ConversionQueueService],
})
export class ConversionsModule {}
