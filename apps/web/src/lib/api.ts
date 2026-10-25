import axios from 'axios';

const BASE_URL = import.meta.env['VITE_API_URL'] ?? '/api/v1';

export const api = axios.create({
  baseURL: BASE_URL.endsWith('/api/v1') ? BASE_URL : `${BASE_URL}/api/v1`,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
    'X-Requested-With': 'verity',
  },
});

// ── Request interceptor: attach access token from memory ───
let accessToken: string | null = null;

export function setAccessToken(token: string | null) {
  accessToken = token;
}

export function getAccessToken(): string | null {
  return accessToken;
}

api.interceptors.request.use((config) => {
  if (accessToken) {
    config.headers['Authorization'] = `Bearer ${accessToken}`;
  }
  return config;
});

// ── Response interceptor: handle 401 by refreshing ─────────
let refreshPromise: Promise<void> | null = null;

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    if (
      error.response?.status === 401 &&
      !originalRequest._retry &&
      !originalRequest.url?.includes('/auth/refresh')
    ) {
      originalRequest._retry = true;

      if (!refreshPromise) {
        refreshPromise = api
          .post<{ data: { accessToken: string } }>('/auth/refresh')
          .then((res) => {
            setAccessToken(res.data.data.accessToken);
          })
          .catch(() => {
            setAccessToken(null);
            window.location.href = '/auth/signin';
          })
          .finally(() => {
            refreshPromise = null;
          });
      }

      await refreshPromise;

      if (accessToken) {
        originalRequest.headers['Authorization'] = `Bearer ${accessToken}`;
        return api(originalRequest);
      }
    }

    return Promise.reject(error);
  },
);
