import type { ConversionStatus, ConversionType } from '@toolbox/contracts';
import { t } from '@/i18n';

export const formatDateTime = (value: string): string => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return `${date.getFullYear()}/${String(date.getMonth() + 1).padStart(2, '0')}/${String(
    date.getDate(),
  ).padStart(2, '0')} ${String(date.getHours()).padStart(2, '0')}:${String(
    date.getMinutes(),
  ).padStart(2, '0')}`;
};

export const formatFileSize = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
};

export const conversionTypeLabel = (type: ConversionType): string => {
  const labels: Record<ConversionType, string> = {
    PDF_TO_WORD: t('pdfToWord'),
    WORD_TO_PDF: t('wordToPdf'),
    PDF_TO_IMAGES: t('pdfToImages'),
    IMAGES_TO_PDF: t('imagesToPdf'),
  };
  return labels[type];
};

export const conversionStatusLabel = (status: ConversionStatus): string => {
  const labels: Record<ConversionStatus, string> = {
    QUEUED: t('queued'),
    PROCESSING: t('processing'),
    SUCCEEDED: t('succeeded'),
    FAILED: t('failed'),
    EXPIRED: t('expired'),
  };
  return labels[status];
};
