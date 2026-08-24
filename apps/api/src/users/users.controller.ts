import {
  Body,
  Controller,
  Get,
  Patch,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../common/current-user.decorator';
import { uploadMulterOptions } from '../storage/multer-options';
import type { UploadedDiskFile } from '../storage/storage.service';
import { UpdateProfileDto } from './users.dto';
import { UsersService } from './users.service';

@Controller('me')
@UseGuards(JwtAuthGuard)
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  get(@CurrentUser() user: AuthenticatedUser) {
    return this.users.get(user.userId);
  }

  @Patch()
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Body() input: UpdateProfileDto,
  ) {
    return this.users.update(user.userId, input.nickname);
  }

  @Post('avatar')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @UseInterceptors(FileInterceptor('file', uploadMulterOptions()))
  avatar(
    @CurrentUser() user: AuthenticatedUser,
    @UploadedFile() file?: UploadedDiskFile,
  ) {
    return this.users.updateAvatar(user.userId, file);
  }
}
