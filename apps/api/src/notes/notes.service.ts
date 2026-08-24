import { HttpStatus, Injectable } from '@nestjs/common';
import { API_ERROR_CODE, type NoteDto, type NoteListDto } from '@toolbox/contracts';
import { ApiError } from '../common/api-error';
import { PrismaService } from '../prisma/prisma.service';
import type {
  CreateNoteDto,
  ListNotesQueryDto,
  UpdateNoteDto,
} from './notes.dto';

@Injectable()
export class NotesService {
  constructor(private readonly prisma: PrismaService) {}

  async list(
    userId: string,
    query: ListNotesQueryDto,
  ): Promise<NoteListDto> {
    const take = query.limit + 1;
    const items = await this.prisma.note.findMany({
      where: {
        userId,
        deletedAt: null,
        ...(query.query
          ? {
              OR: [
                { title: { contains: query.query, mode: 'insensitive' } },
                { content: { contains: query.query, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      orderBy: [{ isPinned: 'desc' }, { updatedAt: 'desc' }, { id: 'desc' }],
      take,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
    });
    const hasMore = items.length > query.limit;
    const page = hasMore ? items.slice(0, query.limit) : items;
    return {
      items: page.map((note) => this.present(note)),
      nextCursor: hasMore ? page.at(-1)!.id : null,
    };
  }

  async get(userId: string, noteId: string): Promise<NoteDto> {
    const note = await this.prisma.note.findFirst({
      where: { id: noteId, userId, deletedAt: null },
    });
    if (!note) this.throwNotFound();
    return this.present(note);
  }

  async create(userId: string, input: CreateNoteDto): Promise<NoteDto> {
    const note = await this.prisma.note.create({
      data: {
        userId,
        title: input.title.trim(),
        content: input.content,
      },
    });
    return this.present(note);
  }

  async update(
    userId: string,
    noteId: string,
    input: UpdateNoteDto,
  ): Promise<NoteDto> {
    const result = await this.prisma.note.updateMany({
      where: {
        id: noteId,
        userId,
        deletedAt: null,
        version: input.version,
      },
      data: {
        ...(input.title !== undefined ? { title: input.title.trim() } : {}),
        ...(input.content !== undefined ? { content: input.content } : {}),
        ...(input.isPinned !== undefined
          ? { isPinned: input.isPinned }
          : {}),
        version: { increment: 1 },
      },
    });
    if (result.count === 0) {
      const exists = await this.prisma.note.count({
        where: { id: noteId, userId, deletedAt: null },
      });
      if (!exists) this.throwNotFound();
      throw new ApiError(
        API_ERROR_CODE.NOTE_CONFLICT,
        'The note was updated on another device',
        HttpStatus.CONFLICT,
      );
    }
    return this.get(userId, noteId);
  }

  async remove(userId: string, noteId: string): Promise<void> {
    const result = await this.prisma.note.updateMany({
      where: { id: noteId, userId, deletedAt: null },
      data: { deletedAt: new Date(), version: { increment: 1 } },
    });
    if (!result.count) this.throwNotFound();
  }

  private present(note: {
    id: string;
    title: string;
    content: string;
    isPinned: boolean;
    version: number;
    createdAt: Date;
    updatedAt: Date;
  }): NoteDto {
    return {
      id: note.id,
      title: note.title,
      content: note.content,
      isPinned: note.isPinned,
      version: note.version,
      createdAt: note.createdAt.toISOString(),
      updatedAt: note.updatedAt.toISOString(),
    };
  }

  private throwNotFound(): never {
    throw new ApiError(
      API_ERROR_CODE.NOTE_NOT_FOUND,
      'Note not found',
      HttpStatus.NOT_FOUND,
    );
  }
}
