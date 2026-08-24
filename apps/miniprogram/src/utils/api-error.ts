import { API_ERROR_CODE } from '@toolbox/contracts';
import { t } from '@/i18n';
import { ApiClientError } from '@/api/client';

export const messageForError = (error: unknown): string => {
  if (!(error instanceof ApiClientError)) return t('operationFailed');
  if (error.code === API_ERROR_CODE.NOTE_CONFLICT) return t('noteConflict');
  if (error.code === API_ERROR_CODE.RATE_LIMITED) return t('requestTooFrequent');
  if (error.statusCode >= 500) return t('serverUnavailable');
  return t('operationFailed');
};
