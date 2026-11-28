import axios from 'axios';

const baseURL = (import.meta.env.VITE_API_BASE_URL || '').trim() || '/api';

// Access token stored strictly in React/JS memory — NEVER in localStorage or sessionStorage
let inMemoryAccessToken: string | null = null;
let inMemoryVaultToken: string | null = null;

export function setInMemoryAccessToken(token: string | null) {
  inMemoryAccessToken = token;
}

export function getInMemoryAccessToken() {
  return inMemoryAccessToken;
}

export function setInMemoryVaultToken(token: string | null) {
  inMemoryVaultToken = token;
}

export function getInMemoryVaultToken() {
  return inMemoryVaultToken;
}

export const api = axios.create({
  baseURL,
  withCredentials: true,
  headers: {
    'X-Requested-With': 'XMLHttpRequest',
  },
});

api.interceptors.request.use((config) => {
  if (inMemoryAccessToken) {
    config.headers.Authorization = `Bearer ${inMemoryAccessToken}`;
  }
  if (inMemoryVaultToken) {
    config.headers['X-Vault-Token'] = inMemoryVaultToken;
  }
  return config;
});

let refreshPromise: Promise<string | null> | null = null;

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    if (
      error.response?.status === 401 &&
      !originalRequest?._retry &&
      !originalRequest?.url?.includes('/auth/login') &&
      !originalRequest?.url?.includes('/auth/refresh') &&
      !originalRequest?.url?.includes('/auth/setup')
    ) {
      originalRequest._retry = true;
      if (!refreshPromise) {
        refreshPromise = api
          .post('/auth/refresh')
          .then((res) => {
            const nextToken = res.data?.data?.accessToken || null;
            setInMemoryAccessToken(nextToken);
            return nextToken;
          })
          .catch(() => {
            setInMemoryAccessToken(null);
            return null;
          })
          .finally(() => {
            refreshPromise = null;
          });
      }

      const freshToken = await refreshPromise;
      if (freshToken) {
        originalRequest.headers.Authorization = `Bearer ${freshToken}`;
        return api(originalRequest);
      }
    }
    return Promise.reject(error);
  }
);
