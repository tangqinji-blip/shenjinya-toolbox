import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Max,
  Min,
} from 'class-validator';

export class ListNotesQueryDto {
  @IsOptional()
  @IsString()
  @Length(1, 100)
  query?: string;

  @IsOptional()
  @IsString()
  cursor?: string;

  @IsOptional()
  @Transform(({ value }) => Number(value))
  @IsInt()
  @Min(1)
  @Max(50)
  limit = 20;
}

export class CreateNoteDto {
  @IsOptional()
  @IsString()
  @Length(0, 120)
  title = '';

  @IsOptional()
  @IsString()
  @Length(0, 100_000)
  content = '';
}

export class UpdateNoteDto {
  @IsInt()
  @Min(1)
  version!: number;

  @IsOptional()
  @IsString()
  @Length(0, 120)
  title?: string;

  @IsOptional()
  @IsString()
  @Length(0, 100_000)
  content?: string;

  @IsOptional()
  @IsBoolean()
  isPinned?: boolean;
}
