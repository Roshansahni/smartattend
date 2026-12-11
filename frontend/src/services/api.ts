import axios from 'axios';

export const GIST_ID = '436f9921a92a8925e6432d97c4b8eb5a';
export const BACKEND_REGISTRY_URL =
  `https://gist.githubusercontent.com/Roshansahni/${GIST_ID}/raw/smartattend-backend.json`;
export const BACKEND_GIST_API_URL =
  `https://api.github.com/gists/${GIST_ID}`;

let discoveredApiUrl: string | null = null;
let discoveryPromise: Promise<string> | null = null;

export async function fetchWithTimeout(url: string, timeoutMs = 4500): Promise<Response> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    return await fetch(url, {
      cache: 'no-store',
      signal: controller ? controller.signal : undefined,
    });
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export function getBaseUrl(): string {
  if (typeof window !== 'undefined') {
    const custom = localStorage.getItem('smartattend_custom_api');
    if (custom) return custom;
    if (window.location.hostname.includes('github.io')) {
      if (discoveredApiUrl) return discoveredApiUrl;
      const cached = localStorage.getItem('smartattend_discovered_api');
      if (cached && !cached.includes('api.trycloudflare.com')) return cached;
      return 'http://localhost:8000/api/v1';
    }
  }
  if (import.meta.env.VITE_API_BASE_URL && !import.meta.env.VITE_API_BASE_URL.startsWith('/')) {
    return import.meta.env.VITE_API_BASE_URL;
  }
  return '/api/v1';
}

export async function discoverLiveBackend(force = false): Promise<string> {
  if (typeof window === 'undefined') return getBaseUrl();

  const custom = localStorage.getItem('smartattend_custom_api');
  if (custom) return custom;

  if (!window.location.hostname.includes('github.io')) {
    return getBaseUrl();
  }

  if (discoveredApiUrl && !force) {
    return discoveredApiUrl;
  }

  if (discoveryPromise && !force) {
    return discoveryPromise;
  }

  discoveryPromise = (async (): Promise<string> => {
    try {
      const apiRes = await fetchWithTimeout(BACKEND_GIST_API_URL, 4500);
      if (apiRes.ok) {
        const gistObj = await apiRes.json();
        const rawContent = gistObj?.files?.['smartattend-backend.json']?.content;
        if (rawContent) {
          const parsed = JSON.parse(rawContent);
          if (parsed?.api_url && typeof parsed.api_url === 'string' && !parsed.api_url.includes('api.trycloudflare.com')) {
            const resolved = parsed.api_url.trim().replace(/\/+$/, '');
            discoveredApiUrl = resolved;
            localStorage.setItem('smartattend_discovered_api', resolved);
            return resolved;
          }
        }
      }
    } catch {
      // Fall through to raw URL fallback
    }

    try {
      const res = await fetchWithTimeout(`${BACKEND_REGISTRY_URL}?cb=${Date.now()}`, 4500);
      if (res.ok) {
        const json = await res.json();
        if (json?.api_url && typeof json.api_url === 'string' && !json.api_url.includes('api.trycloudflare.com')) {
          const resolved = json.api_url.trim().replace(/\/+$/, '');
          discoveredApiUrl = resolved;
          localStorage.setItem('smartattend_discovered_api', resolved);
          return resolved;
        }
      }
    } catch {
      // Fall back to cached or local URL if offline
    } finally {
      discoveryPromise = null;
    }
    return getBaseUrl();
  })();

  return discoveryPromise!;
}

export const api = axios.create({
  baseURL: getBaseUrl(),
  headers: { 'Content-Type': 'application/json' },
  timeout: 15000,
});

api.interceptors.request.use(async (config) => {
  if (typeof window !== 'undefined' && window.location.hostname.includes('github.io') && !discoveredApiUrl) {
    await discoverLiveBackend();
  }
  config.baseURL = getBaseUrl();
  const token = localStorage.getItem('access_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config;

    if (
      original &&
      !original._tunnelRetried &&
      (!error.response || error.code === 'ERR_NETWORK') &&
      typeof window !== 'undefined' &&
      window.location.hostname.includes('github.io') &&
      !localStorage.getItem('smartattend_custom_api')
    ) {
      original._tunnelRetried = true;
      const prevUrl = getBaseUrl();
      const freshUrl = await discoverLiveBackend(true);
      if (freshUrl && freshUrl !== prevUrl) {
        original.baseURL = freshUrl;
        return api(original);
      }
    }

    if (error.response?.status === 401 && original && !original._retry && !original.url?.includes('/auth/login')) {
      original._retry = true;
      const rf = localStorage.getItem('refresh_token');
      if (rf) {
        try {
          const { data } = await axios.post(`${getBaseUrl()}/auth/refresh`, { refresh_token: rf });
          localStorage.setItem('access_token', data.access_token);
          original.headers.Authorization = `Bearer ${data.access_token}`;
          return api(original);
        } catch {
          const customApi = localStorage.getItem('smartattend_custom_api');
          const discApi = localStorage.getItem('smartattend_discovered_api');
          localStorage.clear();
          if (customApi) localStorage.setItem('smartattend_custom_api', customApi);
          if (discApi) localStorage.setItem('smartattend_discovered_api', discApi);
          window.location.hash = '#/login';
        }
      } else {
        const customApi = localStorage.getItem('smartattend_custom_api');
        const discApi = localStorage.getItem('smartattend_discovered_api');
        localStorage.clear();
        if (customApi) localStorage.setItem('smartattend_custom_api', customApi);
        if (discApi) localStorage.setItem('smartattend_discovered_api', discApi);
        window.location.hash = '#/login';
      }
    }
    return Promise.reject(error);
  }
);
