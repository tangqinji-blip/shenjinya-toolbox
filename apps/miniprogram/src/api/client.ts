import type { ApiErrorResponse } from '@toolbox/contracts';
import { API_BASE_URL } from '@/config/env';

const TOKEN_KEY = 'toolbox.accessToken';
let reloginHandler: (() => Promise<void>) | null = null;
let reloginPromise: Promise<void> | null = null;

export class ApiClientError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
    public readonly details: unknown = null,
    public readonly requestId = '',
  ) {
    super(message);
  }
}

export const getStoredToken = (): string => uni.getStorageSync(TOKEN_KEY) || '';

export const setStoredToken = (token: string): void => {
  if (token) uni.setStorageSync(TOKEN_KEY, token);
  else uni.removeStorageSync(TOKEN_KEY);
};

export const registerReloginHandler = (handler: () => Promise<void>): void => {
  reloginHandler = handler;
};

interface RequestOptions {
  method?: UniApp.RequestOptions['method'] | 'PATCH' | 'DELETE';
  data?: unknown;
  authenticated?: boolean;
  retryAfterLogin?: boolean;
}

export async function request<T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const authenticated = options.authenticated !== false;
  const token = authenticated ? getStoredToken() : '';
  const response = await uni.request({
    url: `${API_BASE_URL}${path}`,
    method: (options.method ?? 'GET') as UniApp.RequestOptions['method'],
    data: options.data as UniApp.RequestOptions['data'],
    timeout: 15_000,
    header: {
      'content-type': 'application/json',
      'x-request-id': createRequestId(),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });

  if (response.statusCode >= 200 && response.statusCode < 300) {
    return response.data as T;
  }
  if (
    response.statusCode === 401 &&
    authenticated &&
    options.retryAfterLogin !== false &&
    reloginHandler
  ) {
    reloginPromise ??= reloginHandler().finally(() => {
      reloginPromise = null;
    });
    await reloginPromise;
    return request<T>(path, { ...options, retryAfterLogin: false });
  }
  throw parseError(response.statusCode, response.data);
}

export async function uploadFile<T>(
  path: string,
  filePath: string,
  onProgress?: (progress: number) => void,
  retryAfterLogin = true,
): Promise<T> {
  const token = getStoredToken();
  return new Promise<T>((resolve, reject) => {
    const task = uni.uploadFile({
      url: `${API_BASE_URL}${path}`,
      filePath,
      name: 'file',
      timeout: 120_000,
      header: {
        'x-request-id': createRequestId(),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      success: async (response) => {
        let body: unknown = null;
        try {
          body = JSON.parse(response.data);
        } catch {
          body = null;
        }
        if (response.statusCode >= 200 && response.statusCode < 300) {
          resolve(body as T);
          return;
        }
        if (response.statusCode === 401 && retryAfterLogin && reloginHandler) {
          try {
            reloginPromise ??= reloginHandler().finally(() => {
              reloginPromise = null;
            });
            await reloginPromise;
            resolve(await uploadFile<T>(path, filePath, onProgress, false));
          } catch (error) {
            reject(error);
          }
          return;
        }
        reject(parseError(response.statusCode, body));
      },
      fail: reject,
    });
    task.onProgressUpdate((event) => onProgress?.(event.progress));
  });
}

export async function downloadAuthenticated(path: string): Promise<string> {
  const token = getStoredToken();
  const response = await uni.downloadFile({
    url: `${API_BASE_URL}${path.replace(/^\/v1/, '')}`,
    timeout: 120_000,
    header: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (response.statusCode >= 200 && response.statusCode < 300) {
    return response.tempFilePath;
  }
  throw new ApiClientError(response.statusCode, 'DOWNLOAD_FAILED', 'Download failed');
}

const parseError = (statusCode: number, data: unknown): ApiClientError => {
  const error = data as Partial<ApiErrorResponse> | null;
  return new ApiClientError(
    statusCode,
    error?.code ?? 'REQUEST_FAILED',
    error?.message ?? 'Request failed',
    error?.details,
    error?.requestId,
  );
};

const createRequestId = (): string =>
  `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
