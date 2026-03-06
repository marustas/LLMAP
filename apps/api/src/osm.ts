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

const OVERPASS_API = "https://overpass-api.de/api/interpreter";
const NOMINATIM_API = "https://nominatim.openstreetmap.org/search";

function toPlace(element: OSMElement): Place | null {
  const lat = element.lat ?? element.center?.lat;
  const lon = element.lon ?? element.center?.lon;

  if (lat == null || lon == null) return null;

  const tags = element.tags ?? {};

  return {
    id: `${element.type}-${element.id}`,
    name: tags.name ?? "Unnamed place",
    category: tags.amenity ?? tags.shop ?? "place",
    latitude: lat,
    longitude: lon,
    address: tags["addr:full"] ?? tags["addr:street"],
    website: tags.website,
    source: "osm"
  };
}

function scorePlace(place: Place, parsed: ParsedPrompt): number {
  const searchable = `${place.name} ${place.category} ${place.address ?? ""}`.toLowerCase();
  return parsed.queryTerms.reduce((score, term) => score + (searchable.includes(term) ? 2 : 0), 0);
}

const CATEGORY_TAG_FILTERS: Record<string, string[]> = {
  cafe: ['["amenity"="cafe"]'],
  restaurant: ['["amenity"="restaurant"]'],
  bar: ['["amenity"="bar"]', '["amenity"="pub"]'],
  bakery: ['["shop"="bakery"]', '["amenity"="cafe"]'],
  coworking: ['["office"="coworking"]', '["amenity"="coworking"]']
};

function buildOverpassQuery(category: string, radiusMeters: number, center: Coordinates) {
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
out center tags 60;
  `.trim();
}

export async function geocodeLocation(locationText: string, contact?: string): Promise<Coordinates | null> {
  const params = new URLSearchParams({
    q: locationText,
    format: "jsonv2",
    limit: "1"
  });

  const response = await fetch(`${NOMINATIM_API}?${params.toString()}`, {
    headers: {
      "User-Agent": contact ? `LLMAP/0.1 (${contact})` : "LLMAP/0.1"
    }
  });

  if (!response.ok) return null;

  const payload = (await response.json()) as Array<{ lat: string; lon: string }>;
  const first = payload[0];

  if (!first) return null;

  return {
    latitude: Number(first.lat),
    longitude: Number(first.lon)
  };
}

export async function findPlacesWithOverpass({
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

  const response = await fetch(OVERPASS_API, {
    method: "POST",
    headers: {
      "Content-Type": "text/plain",
      "User-Agent": contact ? `LLMAP/0.1 (${contact})` : "LLMAP/0.1"
    },
    body: query
  });

  if (!response.ok) {
    throw new Error(`Overpass request failed: ${response.status}`);
  }

  const payload = (await response.json()) as { elements?: OSMElement[] };
  const elements = payload.elements ?? [];

  const places = elements
    .map(toPlace)
    .filter((value): value is Place => Boolean(value))
    .map((place) => ({ place, score: scorePlace(place, parsed) }))
    .sort((a, b) => b.score - a.score || a.place.name.localeCompare(b.place.name))
    .map((entry) => entry.place)
    .slice(0, 40);

  return places;
}
