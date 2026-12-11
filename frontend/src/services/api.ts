import axios from 'axios';

export const GIST_ID = '436f9921a92a8925e6432d97c4b8eb5a';
export const BACKEND_REGISTRY_URL =
  `https://gist.githubusercontent.com/Roshansahni/${GIST_ID}/raw/smartattend-backend.json`;
export const BACKEND_GIST_API_URL =
  `https://api.github.com/gists/${GIST_ID}`;

let discoveredApiUrl: string | null = null;
let discoveredHealthy = false;
let lastDiscoveryReport = '';
let discoveryPromise: Promise<string> | null = null;

function appendCacheBuster(url: string): string {
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}_cb=${Date.now()}`;
}

function isValidBackendUrl(u: unknown): u is string {
  if (typeof u !== 'string') return false;
  const trimmed = u.trim();
  if (!trimmed.startsWith('https://') && !trimmed.startsWith('http://')) return false;
  if (trimmed.includes('api.trycloudflare.com')) return false;
  if (trimmed.includes('dashboard.pinggy.io')) return false;
  if (trimmed.includes('admin.localhost.run')) return false;
  return true;
}

export function getSameOriginRegistryUrl(): string {
  if (typeof window === 'undefined') return '';
  const dir = window.location.pathname.includes('/smartattend') ? '/smartattend/' : '/';
  return `${window.location.origin}${dir}backend.json`;
}

export async function fetchWithTimeout(url: string, timeoutMs = 8500): Promise<Response> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    // Plain GET without extra Cache-Control/Pragma headers prevents CORS preflight blocks on Safari/GitHub raw
    return await fetch(url, {
      signal: controller ? controller.signal : undefined,
    });
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function checkSingleHealth(apiBaseUrl: string, timeoutMs = 8000): Promise<boolean> {
  try {
    const healthUrl = appendCacheBuster(apiBaseUrl.replace(/\/+$/, '') + '/health');
    const res = await fetchWithTimeout(healthUrl, timeoutMs);
    if (!res.ok) return false;
    const data = await res.json().catch(() => null);
    return data?.status === 'healthy';
  } catch {
    return false;
  }
}

function raceFirstHealthy(candidates: string[], timeoutMs = 8000): Promise<string | null> {
  if (candidates.length === 0) return Promise.resolve(null);
  return new Promise((resolve) => {
    let remaining = candidates.length;
    let resolved = false;
    candidates.forEach((url) => {
      checkSingleHealth(url, timeoutMs)
        .then((ok) => {
          if (ok && !resolved) {
            resolved = true;
            resolve(url);
          }
        })
        .catch(() => {})
        .finally(() => {
          remaining -= 1;
          if (remaining === 0 && !resolved) {
            resolve(null);
          }
        });
    });
  });
}

interface ParsedRegistry {
  urls: string[];
  updatedAt: number;
  source: string;
}

function parseRegistryObject(obj: any, source: string): ParsedRegistry | null {
  if (!obj || typeof obj !== 'object') return null;
  const rawList: unknown[] = [
    ...(Array.isArray(obj.api_urls) ? obj.api_urls : []),
    obj.api_url,
  ];
  const seen = new Set<string>();
  const urls: string[] = [];
  for (const item of rawList) {
    if (isValidBackendUrl(item)) {
      const normalized = item.trim().replace(/\/+$/, '');
      if (!seen.has(normalized)) {
        seen.add(normalized);
        urls.push(normalized);
      }
    }
  }
  if (urls.length === 0) return null;
  const parsedTs = typeof obj.updated_at === 'string' ? Date.parse(obj.updated_at) : 0;
  return {
    urls,
    updatedAt: Number.isFinite(parsedTs) ? parsedTs : 0,
    source,
  };
}

export function getBaseUrl(): string {
  if (typeof window !== 'undefined') {
    const custom = localStorage.getItem('smartattend_custom_api');
    if (custom) return custom;
    if (window.location.hostname.includes('github.io')) {
      if (discoveredApiUrl) return discoveredApiUrl;
      const cached = localStorage.getItem('smartattend_discovered_api');
      if (isValidBackendUrl(cached)) return cached;
      return 'http://localhost:8000/api/v1';
    }
  }
  if (import.meta.env.VITE_API_BASE_URL && !import.meta.env.VITE_API_BASE_URL.startsWith('/')) {
    return import.meta.env.VITE_API_BASE_URL;
  }
  return '/api/v1';
}

export function getBackendHealthState(): { healthy: boolean; url: string; report: string } {
  return {
    healthy: discoveredHealthy,
    url: getBaseUrl(),
    report: lastDiscoveryReport,
  };
}

export async function discoverLiveBackend(force = false): Promise<string> {
  if (typeof window === 'undefined') return getBaseUrl();

  const custom = localStorage.getItem('smartattend_custom_api');
  if (custom) {
    discoveredHealthy = await checkSingleHealth(custom, 8000);
    lastDiscoveryReport = discoveredHealthy ? 'Custom endpoint connected' : `Custom unreachable: ${custom}`;
    return custom;
  }

  if (!window.location.hostname.includes('github.io')) {
    const localBase = getBaseUrl();
    discoveredHealthy = await checkSingleHealth(localBase, 5000);
    lastDiscoveryReport = discoveredHealthy ? 'Local backend connected' : 'Local backend unreachable';
    return localBase;
  }

  if (discoveredApiUrl && discoveredHealthy && !force) {
    return discoveredApiUrl;
  }

  if (discoveryPromise && !force) {
    return discoveryPromise;
  }

  const runPromise = (async (): Promise<string> => {
    const sourceStatuses: string[] = [];
    const parsedRegistries: ParsedRegistry[] = [];

    const sameOriginTask = (async () => {
      const url = getSameOriginRegistryUrl();
      if (!url) return;
      try {
        const res = await fetchWithTimeout(appendCacheBuster(url), 8500);
        if (!res.ok) {
          sourceStatuses.push(`Pages:${res.status}`);
          return;
        }
        const json = await res.json();
        const parsed = parseRegistryObject(json, 'Pages');
        if (parsed) {
          parsedRegistries.push(parsed);
          sourceStatuses.push(`Pages:ok(${parsed.urls.length})`);
        } else {
          sourceStatuses.push('Pages:empty');
        }
      } catch {
        sourceStatuses.push('Pages:err');
      }
    })();

    const gistApiTask = (async () => {
      try {
        const res = await fetchWithTimeout(appendCacheBuster(BACKEND_GIST_API_URL), 8500);
        if (!res.ok) {
          sourceStatuses.push(`GistAPI:${res.status}`);
          return;
        }
        const gistObj = await res.json();
        const rawContent = gistObj?.files?.['smartattend-backend.json']?.content;
        const json = rawContent ? JSON.parse(rawContent) : null;
        const parsed = parseRegistryObject(json, 'GistAPI');
        if (parsed) {
          parsedRegistries.push(parsed);
          sourceStatuses.push(`GistAPI:ok(${parsed.urls.length})`);
        } else {
          sourceStatuses.push('GistAPI:empty');
        }
      } catch {
        sourceStatuses.push('GistAPI:err');
      }
    })();

    const gistRawTask = (async () => {
      try {
        const res = await fetchWithTimeout(appendCacheBuster(BACKEND_REGISTRY_URL), 8500);
        if (!res.ok) {
          sourceStatuses.push(`GistRaw:${res.status}`);
          return;
        }
        const json = await res.json();
        const parsed = parseRegistryObject(json, 'GistRaw');
        if (parsed) {
          parsedRegistries.push(parsed);
          sourceStatuses.push(`GistRaw:ok(${parsed.urls.length})`);
        } else {
          sourceStatuses.push('GistRaw:empty');
        }
      } catch {
        sourceStatuses.push('GistRaw:err');
      }
    })();

    await Promise.allSettled([sameOriginTask, gistApiTask, gistRawTask]);

    // Prefer newest payload timestamp first so stale CDN caches never shadow active tunnels
    parsedRegistries.sort((a, b) => b.updatedAt - a.updatedAt);

    const candidateSet = new Set<string>();
    for (const reg of parsedRegistries) {
      for (const u of reg.urls) {
        candidateSet.add(u);
      }
    }

    const cached = localStorage.getItem('smartattend_discovered_api');
    if (candidateSet.size === 0 && isValidBackendUrl(cached)) {
      candidateSet.add(cached.trim().replace(/\/+$/, ''));
    }

    const candidates = Array.from(candidateSet);
    const healthyUrl = await raceFirstHealthy(candidates, 8000);

    if (healthyUrl) {
      discoveredApiUrl = healthyUrl;
      discoveredHealthy = true;
      localStorage.setItem('smartattend_discovered_api', healthyUrl);
      const host = healthyUrl.replace(/^https?:\/\//, '').replace(/\/api\/v1$/, '');
      lastDiscoveryReport = `${sourceStatuses.join(', ')} -> ${host}`;
      return healthyUrl;
    }

    discoveredHealthy = false;
    if (candidates.length > 0) {
      discoveredApiUrl = candidates[0];
    }
    const hosts = candidates
      .map((u) => u.replace(/^https?:\/\//, '').replace(/\/api\/v1$/, ''))
      .slice(0, 3)
      .join(', ');
    lastDiscoveryReport = candidates.length > 0
      ? `Sources [${sourceStatuses.join(', ')}]; unreachable [${hosts}]`
      : `Discovery failed [${sourceStatuses.join(', ')}]`;
    return getBaseUrl();
  })();

  discoveryPromise = runPromise;
  try {
    return await runPromise;
  } finally {
    if (discoveryPromise === runPromise) {
      discoveryPromise = null;
    }
  }
}

export const api = axios.create({
  baseURL: getBaseUrl(),
  headers: { 'Content-Type': 'application/json' },
  timeout: 20000,
});

api.interceptors.request.use(async (config) => {
  if (typeof window !== 'undefined' && window.location.hostname.includes('github.io') && (!discoveredApiUrl || !discoveredHealthy)) {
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
      discoveredHealthy = false;
      const freshUrl = await discoverLiveBackend(true);
      if (freshUrl && discoveredHealthy) {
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
