import { type PromptSearchResponse } from "@llmap/shared";
import { findPlacesWithOverpass, geocodeLocation } from "./osm";
import { parsePrompt } from "./prompt";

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

  const places = await findPlacesWithOverpass({
    center,
    parsed,
    radiusMeters,
    contact
  });

  return {
    interpretedQuery: `${parsed.category}${parsed.locationHint ? ` in ${parsed.locationHint}` : " nearby"}`,
    center,
    places
  };
}
