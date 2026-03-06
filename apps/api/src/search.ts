import { type PromptSearchResponse } from "@llmap/shared";
import { findPlacesByPrompt, geocodeLocation } from "./osm";
import { parsePrompt } from "./prompt";
import { buildSearchCacheKey, getCachedSearch, setCachedSearch } from "./cache";

function formatRadiusLabel(meters: number): string {
  if (meters < 1000) return `${meters}m`;
  return `${(meters / 1000).toFixed(1).replace(".0", "")}km`;
}

export async function searchByPrompt({
  prompt,
  latitude,
  longitude,
  radiusMeters,
  contact
}: {
  prompt: string;
  latitude?: number;
  longitude?: number;
  radiusMeters: number;
  contact?: string;
}): Promise<PromptSearchResponse> {
  const parsed = parsePrompt(prompt);

  const geocodedCenter = parsed.locationHint
    ? await geocodeLocation(parsed.locationHint, contact)
    : null;

  const fallbackCenter =
    latitude !== undefined && longitude !== undefined
      ? { latitude, longitude, source: "device" as const }
      : null;

  const center = geocodedCenter
    ? { ...geocodedCenter, source: "geocoded" as const }
    : fallbackCenter;

  if (!center) {
    throw new Error("Location is required: send either coordinates or include a location in prompt.");
  }

  const effectiveRadiusMeters = parsed.radiusHintMeters ?? radiusMeters;

  const cacheKey = buildSearchCacheKey({
    prompt,
    latitude: center.latitude,
    longitude: center.longitude,
    radiusMeters: effectiveRadiusMeters
  });
  const cached = getCachedSearch(cacheKey);
  if (cached) return cached;

  const places = await findPlacesByPrompt({
    center,
    parsed,
    radiusMeters: effectiveRadiusMeters,
    contact
  });

  const response: PromptSearchResponse = {
    interpretedQuery: `${parsed.category}${parsed.locationHint ? ` in ${parsed.locationHint}` : " nearby"} within ${formatRadiusLabel(effectiveRadiusMeters)}`,
    center,
    places
  };

  setCachedSearch(cacheKey, response);
  return response;
}
