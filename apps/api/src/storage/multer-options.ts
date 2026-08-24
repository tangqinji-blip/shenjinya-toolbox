import type { MulterOptions } from '@nestjs/platform-express/multer/interfaces/multer-options.interface';
import { diskStorage } from 'multer';
import { mkdirSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';

export const uploadMulterOptions = (): MulterOptions => ({
  storage: diskStorage({
    destination: (_request, _file, callback) => {
      const directory = resolve(
        process.env.TOOLBOX_DATA_DIR || '../../data',
        'staging',
      );
      mkdirSync(directory, { recursive: true });
      callback(null, directory);
    },
    filename: (_request, _file, callback) => callback(null, randomUUID()),
  }),
  limits: {
    files: 1,
    fileSize: Number(process.env.MAX_UPLOAD_BYTES || 20 * 1024 * 1024),
  },
});
