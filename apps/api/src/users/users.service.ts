import { HttpStatus, Injectable } from '@nestjs/common';
import { API_ERROR_CODE, FILE_KIND, type UserDto } from '@toolbox/contracts';
import { ApiError } from '../common/api-error';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService, type UploadedDiskFile } from '../storage/storage.service';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  async get(userId: string): Promise<UserDto> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new ApiError(
        API_ERROR_CODE.USER_NOT_FOUND,
        'User not found',
        HttpStatus.NOT_FOUND,
      );
    }
    return this.present(user);
  }

  async update(userId: string, nickname: string): Promise<UserDto> {
    const user = await this.prisma.user.update({
      where: { id: userId },
      data: { nickname: nickname.trim() },
    });
    return this.present(user);
  }

  async updateAvatar(
    userId: string,
    file?: UploadedDiskFile,
  ): Promise<UserDto> {
    const current = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!current) {
      throw new ApiError(
        API_ERROR_CODE.USER_NOT_FOUND,
        'User not found',
        HttpStatus.NOT_FOUND,
      );
    }
    const previousId = /\/v1\/files\/public\/([0-9a-f-]{36})$/i.exec(
      current.avatarUrl ?? '',
    )?.[1];
    const previous = previousId
      ? await this.prisma.storedFile.findFirst({
          where: { id: previousId, userId, purpose: 'AVATAR', status: 'READY' },
        })
      : null;
    const stored = await this.storage.storeUploadedFile(
      userId,
      file,
      'AVATAR',
      [FILE_KIND.JPEG, FILE_KIND.PNG, FILE_KIND.WEBP],
    );
    let user;
    try {
      user = await this.prisma.$transaction(async (transaction) => {
        const updated = await transaction.user.update({
          where: { id: userId },
          data: { avatarUrl: `/v1/files/public/${stored.id}` },
        });
        if (previous) {
          await transaction.storedFile.updateMany({
            where: { id: previous.id, status: 'READY' },
            data: { status: 'DELETED' },
          });
        }
        return updated;
      });
    } catch (error) {
      await this.storage.deleteStoredFile(stored).catch(() => undefined);
      throw error;
    }
    if (previous) {
      await this.storage.removeFileContents(previous.objectKey).catch(() => undefined);
    }
    return this.present(user);
  }

  private present(user: {
    id: string;
    nickname: string;
    avatarUrl: string | null;
  }): UserDto {
    return {
      id: user.id,
      nickname: user.nickname,
      avatarUrl: user.avatarUrl,
    };
  }
}
