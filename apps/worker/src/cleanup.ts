import type { PrismaClient } from '@prisma/client';
import { promises as fs } from 'node:fs';
import { resolve, sep } from 'node:path';

export async function cleanupExpiredFiles(prisma: PrismaClient): Promise<void> {
  const root = resolve(process.env.TOOLBOX_DATA_DIR || '../../data');
  const now = new Date();
  while (true) {
    const expired = await prisma.storedFile.findMany({
      where: {
        status: 'READY',
        expiresAt: { lte: now },
        inputs: {
          none: {
            job: {
              expiresAt: { gt: now },
              status: { in: ['QUEUED', 'PROCESSING', 'FAILED'] },
            },
          },
        },
      },
      take: 100,
    });
    if (!expired.length) break;

    for (const file of expired) {
      const path = resolve(root, file.objectKey);
      if (path.startsWith(`${root}${sep}`)) {
        await fs.unlink(path).catch(() => undefined);
      }
      await prisma.storedFile.updateMany({
        where: { id: file.id, status: 'READY' },
        data: { status: 'DELETED' },
      });
    }
  }

  await prisma.conversionJob.updateMany({
    where: { status: 'SUCCEEDED', expiresAt: { lte: now } },
    data: { status: 'EXPIRED' },
  });
}
