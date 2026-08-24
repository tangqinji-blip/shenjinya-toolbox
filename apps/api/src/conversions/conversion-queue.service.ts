import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue } from 'bullmq';

export const CONVERSION_QUEUE_NAME = 'toolbox-conversions';

@Injectable()
export class ConversionQueueService implements OnModuleDestroy {
  private readonly queue: Queue<{ jobId: string }>;

  constructor(config: ConfigService) {
    const password = config.get<string>('REDIS_PASSWORD') || undefined;
    this.queue = new Queue(CONVERSION_QUEUE_NAME, {
      connection: {
        host: config.get<string>('REDIS_HOST', '127.0.0.1'),
        port: config.get<number>('REDIS_PORT', 6379),
        password,
      },
    });
  }

  async enqueue(jobId: string): Promise<void> {
    const existing = await this.queue.getJob(jobId);
    if (existing) {
      const state = await existing.getState();
      if (state === 'completed' || state === 'failed') {
        await existing.remove();
      } else {
        return;
      }
    }
    await this.queue.add(
      'convert',
      { jobId },
      {
        jobId,
        attempts: 2,
        backoff: { type: 'exponential', delay: 2_000 },
        removeOnComplete: 100,
        removeOnFail: 500,
      },
    );
  }

  async onModuleDestroy(): Promise<void> {
    await this.queue.close();
  }
}
