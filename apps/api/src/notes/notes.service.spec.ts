import { NotesService } from './notes.service';
import { API_ERROR_CODE } from '@toolbox/contracts';

describe('NotesService', () => {
  it('updates only the expected version and returns the incremented note', async () => {
    const updatedAt = new Date('2026-08-20T00:00:00.000Z');
    const prisma = {
      note: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        findFirst: jest.fn().mockResolvedValue({
          id: 'note-1',
          title: '标题',
          content: '内容',
          isPinned: false,
          version: 2,
          createdAt: updatedAt,
          updatedAt,
        }),
      },
    };
    const service = new NotesService(prisma as never);

    const result = await service.update('user-1', 'note-1', {
      version: 1,
      title: '标题',
    });

    expect(prisma.note.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ version: 1 }),
        data: expect.objectContaining({ version: { increment: 1 } }),
      }),
    );
    expect(result.version).toBe(2);
  });

  it('returns a conflict when the supplied version is stale', async () => {
    const prisma = {
      note: {
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
        count: jest.fn().mockResolvedValue(1),
      },
    };
    const service = new NotesService(prisma as never);

    await expect(
      service.update('user-1', 'note-1', { version: 1, content: '本机内容' }),
    ).rejects.toMatchObject({ code: API_ERROR_CODE.NOTE_CONFLICT });
  });
});
