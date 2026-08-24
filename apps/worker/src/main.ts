import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { Worker } from 'bullmq';
import { ConversionProcessor } from './processor';
import { cleanupExpiredFiles } from './cleanup';

const QUEUE_NAME = 'toolbox-conversions';
const prisma = new PrismaClient();
const processor = new ConversionProcessor(prisma);
const password = process.env.REDIS_PASSWORD || undefined;
const connection = {
  host: process.env.REDIS_HOST || '127.0.0.1',
  port: Number(process.env.REDIS_PORT || 6379),
  password,
};

const worker = new Worker<{ jobId: string }>(
  QUEUE_NAME,
  async (job) =>
    processor.process(
      job.data.jobId,
      job.attemptsMade + 1 >= (job.opts.attempts ?? 1),
    ),
  {
    connection,
    concurrency: Number(process.env.CONVERSION_CONCURRENCY || 2),
  },
);

worker.on('completed', (job) => {
  console.info(`Conversion completed: ${job.data.jobId}`);
});

worker.on('failed', (job, error) => {
  console.error(
    `Conversion failed: ${job?.data.jobId ?? 'unknown'}: ${error.message}`,
  );
});

const cleanup = async (): Promise<void> => {
  try {
    await cleanupExpiredFiles(prisma);
  } catch (error) {
    console.error(
      `Expired file cleanup failed: ${error instanceof Error ? error.message : 'unknown error'}`,
    );
  }
};

const cleanupTimer = setInterval(() => void cleanup(), 60 * 60 * 1000);
cleanupTimer.unref();
void cleanup();

const shutdown = async (): Promise<void> => {
  clearInterval(cleanupTimer);
  await worker.close();
  await prisma.$disconnect();
};

process.once('SIGINT', () => void shutdown().finally(() => process.exit(0)));
process.once('SIGTERM', () => void shutdown().finally(() => process.exit(0)));
