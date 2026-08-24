import { resolve } from 'node:path';

type Environment = Record<string, unknown>;

const requiredString = (environment: Environment, key: string): string => {
  const value = String(environment[key] ?? '').trim();
  if (!value) throw new Error(`${key} is required`);
  return value;
};

const integerInRange = (
  environment: Environment,
  key: string,
  fallback: number,
  minimum: number,
  maximum: number,
): number => {
  const raw = environment[key];
  const value = raw === undefined || raw === '' ? fallback : Number(raw);
  if (!Number.isInteger(value) || value < minimum || value > maximum) {
    throw new Error(`${key} must be an integer between ${minimum} and ${maximum}`);
  }
  return value;
};

export const validateEnvironment = (environment: Environment): Environment => {
  const nodeEnv = String(environment.NODE_ENV ?? 'development');
  if (!['development', 'test', 'production'].includes(nodeEnv)) {
    throw new Error('NODE_ENV must be development, test or production');
  }

  const databaseUrl = requiredString(environment, 'DATABASE_URL');
  const parsedDatabaseUrl = new URL(databaseUrl);
  if (!['postgres:', 'postgresql:'].includes(parsedDatabaseUrl.protocol)) {
    throw new Error('DATABASE_URL must use PostgreSQL');
  }

  const jwtSecret = requiredString(environment, 'JWT_SECRET');
  if (jwtSecret.length < 32) {
    throw new Error('JWT_SECRET must contain at least 32 characters');
  }

  const mockLogin = String(environment.WECHAT_MOCK_LOGIN ?? 'false');
  if (!['true', 'false'].includes(mockLogin)) {
    throw new Error('WECHAT_MOCK_LOGIN must be true or false');
  }
  if (nodeEnv === 'production' && mockLogin === 'true') {
    throw new Error('WECHAT_MOCK_LOGIN cannot be enabled in production');
  }
  if (mockLogin !== 'true') {
    requiredString(environment, 'WECHAT_MINIPROGRAM_APP_ID');
    requiredString(environment, 'WECHAT_MINIPROGRAM_APP_SECRET');
    requiredString(environment, 'WECHAT_APP_ID');
    requiredString(environment, 'WECHAT_APP_SECRET');
  }

  return {
    ...environment,
    NODE_ENV: nodeEnv,
    PORT: integerInRange(environment, 'PORT', 3000, 1, 65_535),
    REDIS_HOST: String(environment.REDIS_HOST ?? '127.0.0.1'),
    REDIS_PORT: integerInRange(environment, 'REDIS_PORT', 6379, 1, 65_535),
    REDIS_PASSWORD: String(environment.REDIS_PASSWORD ?? ''),
    JWT_EXPIRES_IN_SECONDS: integerInRange(
      environment,
      'JWT_EXPIRES_IN_SECONDS',
      604_800,
      60,
      31_536_000,
    ),
    WECHAT_API_TIMEOUT_MS: integerInRange(
      environment,
      'WECHAT_API_TIMEOUT_MS',
      8_000,
      1_000,
      30_000,
    ),
    WECHAT_MOCK_LOGIN: mockLogin,
    TOOLBOX_DATA_DIR: resolve(
      String(environment.TOOLBOX_DATA_DIR ?? '../../data'),
    ),
    FILE_TTL_HOURS: integerInRange(
      environment,
      'FILE_TTL_HOURS',
      24,
      1,
      720,
    ),
    MAX_UPLOAD_BYTES: integerInRange(
      environment,
      'MAX_UPLOAD_BYTES',
      20 * 1024 * 1024,
      1024,
      100 * 1024 * 1024,
    ),
  };
};
