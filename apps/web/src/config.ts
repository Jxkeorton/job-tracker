declare global {
  interface Window {
    __APP_CONFIG__?: { API_URL?: string };
  }
}

export const DEFAULT_API_URL = 'http://localhost:3000';

// Order: runtime value, then VITE_API_URL (Vite dev server), then the local default.
// Empty strings count as unset.
export function resolveApiUrl(runtime: string | undefined, buildTime: string | undefined): string {
  return runtime || buildTime || DEFAULT_API_URL;
}

const runtimeConfig = typeof window === 'undefined' ? undefined : window.__APP_CONFIG__;

export const API_URL = resolveApiUrl(runtimeConfig?.API_URL, import.meta.env.VITE_API_URL);
