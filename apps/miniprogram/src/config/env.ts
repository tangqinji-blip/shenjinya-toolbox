export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:3000/v1';

export const USE_MOCK_LOGIN = import.meta.env.VITE_USE_MOCK_LOGIN === 'true';

export const resolveApiAssetUrl = (path: string | null): string => {
  if (!path) return '';
  if (/^https?:\/\//i.test(path)) return path;
  const origin = API_BASE_URL.replace(/\/v1\/?$/, '');
  return `${origin}${path.startsWith('/') ? path : `/${path}`}`;
};
