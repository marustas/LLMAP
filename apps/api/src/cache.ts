import type { PromptSearchResponse } from "@llmap/shared";

type CacheEntry = {
  expiresAt: number;
  value: PromptSearchResponse;
};

const searchCache = new Map<string, CacheEntry>();
const SEARCH_CACHE_TTL_MS = 1000 * 60 * 2;
const SEARCH_CACHE_MAX_ITEMS = 200;

function roundCoord(value: number): number {
  return Math.round(value * 1000) / 1000;
}

export function buildSearchCacheKey(input: {
  prompt: string;
  latitude: number;
  longitude: number;
  radiusMeters: number;
}): string {
  const normalizedPrompt = input.prompt.trim().toLowerCase();
  return [
    normalizedPrompt,
    roundCoord(input.latitude),
    roundCoord(input.longitude),
    Math.round(input.radiusMeters)
  ].join("|");
}

export function getCachedSearch(cacheKey: string): PromptSearchResponse | null {
  const cached = searchCache.get(cacheKey);
  if (!cached) return null;

  if (cached.expiresAt < Date.now()) {
    searchCache.delete(cacheKey);
    return null;
  }

  return cached.value;
}

export function setCachedSearch(cacheKey: string, value: PromptSearchResponse): void {
  if (searchCache.size >= SEARCH_CACHE_MAX_ITEMS) {
    const oldestKey = searchCache.keys().next().value;
    if (oldestKey) searchCache.delete(oldestKey);
  }

  searchCache.set(cacheKey, {
    value,
    expiresAt: Date.now() + SEARCH_CACHE_TTL_MS
  });
}
