import assert from 'node:assert/strict';
import test from 'node:test';
import { cleanupExpiredFiles } from './cleanup';

test('cleanup drains every expired-file batch', async () => {
  const findManyResults = [
    Array.from({ length: 100 }, (_, index) => ({
      id: `first-${index}`,
      objectKey: '../invalid-path',
    })),
    [{ id: 'last', objectKey: '../invalid-path' }],
    [],
  ];
  const updatedFiles: string[] = [];
  const prisma = {
    storedFile: {
      findMany: async () => findManyResults.shift() ?? [],
      updateMany: async ({ where }: { where: { id: string } }) => {
        updatedFiles.push(where.id);
        return { count: 1 };
      },
    },
    conversionJob: {
      updateMany: async () => ({ count: 0 }),
    },
  };

  await cleanupExpiredFiles(prisma as never);

  assert.equal(updatedFiles.length, 101);
  assert.equal(findManyResults.length, 0);
});
