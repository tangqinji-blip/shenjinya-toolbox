export const AUTH_PROVIDER = {
  WECHAT_MINIPROGRAM: 'WECHAT_MINIPROGRAM',
  WECHAT_APP: 'WECHAT_APP',
  MOCK: 'MOCK',
} as const;

export type AuthProvider =
  (typeof AUTH_PROVIDER)[keyof typeof AUTH_PROVIDER];

export const CONVERSION_TYPE = {
  PDF_TO_WORD: 'PDF_TO_WORD',
  WORD_TO_PDF: 'WORD_TO_PDF',
  PDF_TO_IMAGES: 'PDF_TO_IMAGES',
  IMAGES_TO_PDF: 'IMAGES_TO_PDF',
} as const;

export type ConversionType =
  (typeof CONVERSION_TYPE)[keyof typeof CONVERSION_TYPE];

export const CONVERSION_STATUS = {
  QUEUED: 'QUEUED',
  PROCESSING: 'PROCESSING',
  SUCCEEDED: 'SUCCEEDED',
  FAILED: 'FAILED',
  EXPIRED: 'EXPIRED',
} as const;

export type ConversionStatus =
  (typeof CONVERSION_STATUS)[keyof typeof CONVERSION_STATUS];

export const FILE_KIND = {
  PDF: 'PDF',
  DOCX: 'DOCX',
  JPEG: 'JPEG',
  PNG: 'PNG',
  WEBP: 'WEBP',
} as const;

export type FileKind = (typeof FILE_KIND)[keyof typeof FILE_KIND];

export const API_ERROR_CODE = {
  UNAUTHORIZED: 'UNAUTHORIZED',
  VALIDATION_FAILED: 'VALIDATION_FAILED',
  USER_NOT_FOUND: 'USER_NOT_FOUND',
  NOTE_NOT_FOUND: 'NOTE_NOT_FOUND',
  NOTE_CONFLICT: 'NOTE_CONFLICT',
  INVALID_FILE: 'INVALID_FILE',
  FILE_TOO_LARGE: 'FILE_TOO_LARGE',
  FILE_NOT_FOUND: 'FILE_NOT_FOUND',
  INVALID_CONVERSION: 'INVALID_CONVERSION',
  CONVERSION_NOT_FOUND: 'CONVERSION_NOT_FOUND',
  CONVERSION_FAILED: 'CONVERSION_FAILED',
  RATE_LIMITED: 'RATE_LIMITED',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
} as const;

export type ApiErrorCode =
  (typeof API_ERROR_CODE)[keyof typeof API_ERROR_CODE];

export interface ApiErrorResponse {
  code: ApiErrorCode | string;
  message: string;
  requestId: string;
  details: unknown;
}

export interface UserDto {
  id: string;
  nickname: string;
  avatarUrl: string | null;
}

export interface LoginResponseDto {
  accessToken: string;
  user: UserDto;
}

export interface NoteDto {
  id: string;
  title: string;
  content: string;
  isPinned: boolean;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface NoteListDto {
  items: NoteDto[];
  nextCursor: string | null;
}

export interface StoredFileDto {
  id: string;
  originalName: string;
  kind: FileKind;
  mimeType: string;
  size: number;
  expiresAt: string;
}

export interface ConversionOutputDto extends StoredFileDto {
  downloadPath: string;
}

export interface ConversionJobDto {
  id: string;
  type: ConversionType;
  status: ConversionStatus;
  progress: number;
  errorCode: string | null;
  errorMessage: string | null;
  sourceFiles: StoredFileDto[];
  outputs: ConversionOutputDto[];
  createdAt: string;
  updatedAt: string;
  expiresAt: string;
}

export interface ConversionListDto {
  items: ConversionJobDto[];
  nextCursor: string | null;
}
