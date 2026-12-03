import { offlineConfig } from '@/shared/config/offline';

export async function readSavedAt(href: string): Promise<string | null> {
  try {
    const saved = await caches.match(href, { ignoreVary: true });
    const value = saved?.headers.get(offlineConfig.savedAtHeader) ?? null;

    return value !== null && Number.isFinite(Date.parse(value)) ? value : null;
  } catch {
    return null;
  }
}
