import { type Place } from "@llmap/shared";
import type { ParsedPrompt } from "./prompt";

type Coordinates = {
  latitude: number;
  longitude: number;
};

type OSMElement = {
  id: number;
  type: "node" | "way" | "relation";
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
};

type NominatimPlace = {
  place_id: number;
  lat: string;
  lon: string;
  display_name: string;
  name?: string;
  type?: string;
  class?: string;
  category?: string;
  extratags?: Record<string, string>;
};

const OVERPASS_API = "https://overpass-api.de/api/interpreter";
const NOMINATIM_SEARCH_API = "https://nominatim.openstreetmap.org/search";
const REQUEST_TIMEOUT_MS = 12000;

const CATEGORY_TAG_FILTERS: Record<string, string[]> = {
  cafe: ['["amenity"="cafe"]', '["amenity"="coffee_shop"]'],
  restaurant: ['["amenity"="restaurant"]', '["amenity"="fast_food"]'],
  bar: ['["amenity"="bar"]', '["amenity"="pub"]'],
  bakery: ['["shop"="bakery"]', '["amenity"="cafe"]'],
  coworking: ['["office"="coworking"]', '["amenity"="coworking"]']
};

const CATEGORY_TEXT_HINT: Record<string, string> = {
  cafe: "cafe coffee",
  restaurant: "restaurant food",
  bar: "bar pub",
  bakery: "bakery pastry",
  coworking: "coworking workspace"
};

async function fetchJsonWithTimeout<T>(
  url: string,
  options: RequestInit,
  timeoutMs = REQUEST_TIMEOUT_MS
): Promise<T | null> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal
    });

    if (!response.ok) return null;

    return (await response.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}

function normalizeText(input: string | undefined): string {
  return (input ?? "")
    .toLowerCase()
    .replace(/[^\p{L}\d\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function haversineDistanceMeters(a: Coordinates, b: Coordinates): number {
  const earthRadiusMeters = 6371000;
  const toRadians = (value: number) => (value * Math.PI) / 180;

  const dLat = toRadians(b.latitude - a.latitude);
  const dLon = toRadians(b.longitude - a.longitude);

  const lat1 = toRadians(a.latitude);
  const lat2 = toRadians(b.latitude);

  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);

  return 2 * earthRadiusMeters * Math.asin(Math.sqrt(h));
}

function termScore(text: string, terms: string[]): number {
  if (!terms.length) return 0;

  return terms.reduce((score, term) => {
    if (text.includes(term)) return score + 5;
    return score;
  }, 0);
}

function buildOverpassQuery(category: string, radiusMeters: number, center: Coordinates): string {
  const filters = CATEGORY_TAG_FILTERS[category] ?? ['["amenity"="cafe"]'];
  const selectors = filters
    .map(
      (filter) => `  node${filter}(around:${radiusMeters},${center.latitude},${center.longitude});
  way${filter}(around:${radiusMeters},${center.latitude},${center.longitude});
  relation${filter}(around:${radiusMeters},${center.latitude},${center.longitude});`
    )
    .join("\n");

  return `
[out:json][timeout:25];
(
${selectors}
);
out center tags 120;
`.trim();
}

function toOverpassPlace(element: OSMElement, center: Coordinates): Place | null {
  const latitude = element.lat ?? element.center?.lat;
  const longitude = element.lon ?? element.center?.lon;

  if (latitude == null || longitude == null) return null;

  const tags = element.tags ?? {};

  return {
    id: `osm-${element.type}-${element.id}`,
    name: tags.name ?? "Unnamed place",
    category: tags.amenity ?? tags.shop ?? tags.office ?? "place",
    latitude,
    longitude,
    distanceMeters: haversineDistanceMeters(center, { latitude, longitude }),
    address: tags["addr:full"] ?? tags["addr:street"] ?? tags["addr:city"],
    website: tags.website,
    source: "osm"
  };
}

function toNominatimPlace(item: NominatimPlace, center: Coordinates): Place | null {
  const latitude = Number(item.lat);
  const longitude = Number(item.lon);

  if (Number.isNaN(latitude) || Number.isNaN(longitude)) return null;

  const category = item.type ?? item.category ?? item.class ?? "place";

  return {
    id: `nominatim-${item.place_id}`,
    name: item.name?.trim() || item.display_name.split(",")[0]?.trim() || "Unnamed place",
    category,
    latitude,
    longitude,
    distanceMeters: haversineDistanceMeters(center, { latitude, longitude }),
    address: item.display_name,
    website: item.extratags?.website,
    source: "nominatim"
  };
}

function dedupePlaces(places: Place[]): Place[] {
  const unique: Place[] = [];

  for (const place of places) {
    const normalizedName = normalizeText(place.name);

    const existingIndex = unique.findIndex((item) => {
      const sameName = normalizeText(item.name) === normalizedName;
      if (!sameName) return false;

      const distance = haversineDistanceMeters(
        { latitude: item.latitude, longitude: item.longitude },
        { latitude: place.latitude, longitude: place.longitude }
      );

      return distance < 120;
    });

    if (existingIndex === -1) {
      unique.push(place);
      continue;
    }

    const existing = unique[existingIndex];
    const existingDistance = existing.distanceMeters ?? Number.MAX_SAFE_INTEGER;
    const currentDistance = place.distanceMeters ?? Number.MAX_SAFE_INTEGER;

    if (currentDistance < existingDistance) {
      unique[existingIndex] = place;
    }
  }

  return unique;
}

function relevanceScore(place: Place, parsed: ParsedPrompt): number {
  const searchBlob = normalizeText(`${place.name} ${place.category} ${place.address ?? ""}`);
  const byTerm = termScore(searchBlob, parsed.queryTerms);
  const categoryBonus = searchBlob.includes(parsed.category) ? 8 : 0;
  const sourceBonus = place.source === "osm" ? 3 : 0;
  const distancePenalty = Math.min((place.distanceMeters ?? 0) / 850, 12);

  return byTerm + categoryBonus + sourceBonus - distancePenalty;
}

function buildNominatimParams({
  parsed,
  center,
  radiusMeters
}: {
  parsed: ParsedPrompt;
  center: Coordinates;
  radiusMeters: number;
}): URLSearchParams {
  const latDelta = radiusMeters / 111320;
  const lonDelta = radiusMeters / (111320 * Math.max(Math.cos((center.latitude * Math.PI) / 180), 0.2));

  const left = center.longitude - lonDelta;
  const right = center.longitude + lonDelta;
  const top = center.latitude + latDelta;
  const bottom = center.latitude - latDelta;

  const q = `${parsed.rawPrompt} ${CATEGORY_TEXT_HINT[parsed.category] ?? parsed.category}`.trim();

  return new URLSearchParams({
    q,
    format: "jsonv2",
    limit: "40",
    addressdetails: "1",
    extratags: "1",
    bounded: "1",
    viewbox: `${left},${top},${right},${bottom}`
  });
}

async function fetchOverpassPlaces({
  center,
  parsed,
  radiusMeters,
  contact
}: {
  center: Coordinates;
  parsed: ParsedPrompt;
  radiusMeters: number;
  contact?: string;
}): Promise<Place[]> {
  const query = buildOverpassQuery(parsed.category, radiusMeters, center);
  const payload = await fetchJsonWithTimeout<{ elements?: OSMElement[] }>(
    OVERPASS_API,
    {
      method: "POST",
      headers: {
        "Content-Type": "text/plain",
        "User-Agent": contact ? `LLMAP/0.1 (${contact})` : "LLMAP/0.1"
      },
      body: query
    },
    15000
  );

  if (!payload) return [];

  return (payload.elements ?? [])
    .map((element) => toOverpassPlace(element, center))
    .filter((value): value is Place => Boolean(value));
}

async function fetchNominatimPlaces({
  center,
  parsed,
  radiusMeters,
  contact
}: {
  center: Coordinates;
  parsed: ParsedPrompt;
  radiusMeters: number;
  contact?: string;
}): Promise<Place[]> {
  const params = buildNominatimParams({ parsed, center, radiusMeters });
  const payload = await fetchJsonWithTimeout<NominatimPlace[]>(
    `${NOMINATIM_SEARCH_API}?${params.toString()}`,
    {
      headers: {
        "User-Agent": contact ? `LLMAP/0.1 (${contact})` : "LLMAP/0.1"
      }
    }
  );

  if (!payload) return [];

  return payload
    .map((item) => toNominatimPlace(item, center))
    .filter((value): value is Place => Boolean(value));
}

export async function geocodeLocation(locationText: string, contact?: string): Promise<Coordinates | null> {
  const params = new URLSearchParams({
    q: locationText,
    format: "jsonv2",
    limit: "1"
  });

  const payload = await fetchJsonWithTimeout<Array<{ lat: string; lon: string }>>(
    `${NOMINATIM_SEARCH_API}?${params.toString()}`,
    {
      headers: {
        "User-Agent": contact ? `LLMAP/0.1 (${contact})` : "LLMAP/0.1"
      }
    }
  );
  if (!payload) return null;
  const first = payload[0];

  if (!first) return null;

  return {
    latitude: Number(first.lat),
    longitude: Number(first.lon)
  };
}

export async function findPlacesByPrompt({
  center,
  parsed,
  radiusMeters,
  contact
}: {
  center: Coordinates;
  parsed: ParsedPrompt;
  radiusMeters: number;
  contact?: string;
}): Promise<Place[]> {
  const results = await Promise.allSettled([
    fetchOverpassPlaces({ center, parsed, radiusMeters, contact }),
    fetchNominatimPlaces({ center, parsed, radiusMeters, contact })
  ]);

  const placesFromProviders = results
    .filter((result): result is PromiseFulfilledResult<Place[]> => result.status === "fulfilled")
    .flatMap((result) => result.value);

  if (placesFromProviders.length === 0) {
    throw new Error("Failed to retrieve places from upstream providers.");
  }

  const merged = dedupePlaces(placesFromProviders);

  return merged
    .sort((a, b) => {
      const scoreDelta = relevanceScore(b, parsed) - relevanceScore(a, parsed);
      if (scoreDelta !== 0) return scoreDelta;

      const distanceDelta = (a.distanceMeters ?? 0) - (b.distanceMeters ?? 0);
      if (distanceDelta !== 0) return distanceDelta;

      return a.name.localeCompare(b.name);
    })
    .slice(0, 40);
}
