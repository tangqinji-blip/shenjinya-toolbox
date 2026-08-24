import { API_ERROR_CODE, type ConversionJobDto } from '@toolbox/contracts';
import { ConversionsService } from './conversions.service';

const failedJob = {
  id: '11111111-1111-4111-8111-111111111111',
  userId: '22222222-2222-4222-8222-222222222222',
  status: 'FAILED',
  expiresAt: new Date(Date.now() + 60_000),
};

describe('ConversionsService retry', () => {
  it('transitions a failed job once before enqueueing it', async () => {
    const prisma = {
      conversionJob: {
        findFirst: jest.fn().mockResolvedValue(failedJob),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
    };
    const queue = { enqueue: jest.fn().mockResolvedValue(undefined) };
    const service = new ConversionsService(prisma as never, {} as never, queue as never);
    jest.spyOn(service, 'get').mockResolvedValue({ id: failedJob.id } as ConversionJobDto);

    await service.retry(failedJob.userId, failedJob.id);

    expect(prisma.conversionJob.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ status: 'FAILED' }),
        data: expect.objectContaining({ status: 'QUEUED' }),
      }),
    );
    expect(queue.enqueue).toHaveBeenCalledTimes(1);
  });

  it('restores FAILED when Redis rejects the enqueue operation', async () => {
    const prisma = {
      conversionJob: {
        findFirst: jest.fn().mockResolvedValue(failedJob),
        updateMany: jest
          .fn()
          .mockResolvedValueOnce({ count: 1 })
          .mockResolvedValueOnce({ count: 1 }),
      },
    };
    const queue = { enqueue: jest.fn().mockRejectedValue(new Error('offline')) };
    const service = new ConversionsService(prisma as never, {} as never, queue as never);

    await expect(service.retry(failedJob.userId, failedJob.id)).rejects.toMatchObject({
      code: API_ERROR_CODE.CONVERSION_FAILED,
    });
    expect(prisma.conversionJob.updateMany).toHaveBeenLastCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: 'FAILED' }) }),
    );
  });
});
