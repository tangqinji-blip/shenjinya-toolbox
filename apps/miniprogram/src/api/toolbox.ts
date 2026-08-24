import type {
  ConversionJobDto,
  ConversionListDto,
  ConversionType,
  LoginResponseDto,
  NoteDto,
  NoteListDto,
  StoredFileDto,
  UserDto,
} from '@toolbox/contracts';
import type { AuthProvider } from '@toolbox/contracts';
import { request, uploadFile } from './client';

export const login = (provider: AuthProvider, code: string) =>
  request<LoginResponseDto>('/auth/login', {
    method: 'POST',
    data: { provider, code },
    authenticated: false,
  });

export const getMe = () => request<UserDto>('/me');

export const updateMe = (nickname: string) =>
  request<UserDto>('/me', { method: 'PATCH', data: { nickname } });

export const uploadAvatar = (filePath: string) =>
  uploadFile<UserDto>('/me/avatar', filePath);

export const uploadSourceFile = (
  filePath: string,
  onProgress?: (progress: number) => void,
) => uploadFile<StoredFileDto>('/files', filePath, onProgress);

export const createConversion = (
  type: ConversionType,
  sourceFileIds: string[],
) =>
  request<ConversionJobDto>('/conversions', {
    method: 'POST',
    data: { type, sourceFileIds },
  });

export const getConversion = (id: string) =>
  request<ConversionJobDto>(`/conversions/${id}`);

export const listConversions = (limit = 20, cursor?: string) =>
  request<ConversionListDto>(
    `/conversions?limit=${limit}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`,
  );

export const retryConversion = (id: string) =>
  request<ConversionJobDto>(`/conversions/${id}/retry`, { method: 'POST' });

export const listNotes = (query = '', cursor?: string) =>
  request<NoteListDto>(
    `/notes?limit=50${query ? `&query=${encodeURIComponent(query)}` : ''}${
      cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''
    }`,
  );

export const getNote = (id: string) => request<NoteDto>(`/notes/${id}`);

export const createNote = () =>
  request<NoteDto>('/notes', { method: 'POST', data: {} });

export const updateNote = (
  id: string,
  input: {
    version: number;
    title?: string;
    content?: string;
    isPinned?: boolean;
  },
) => request<NoteDto>(`/notes/${id}`, { method: 'PATCH', data: input });

export const deleteNote = (id: string) =>
  request<void>(`/notes/${id}`, { method: 'DELETE' });
