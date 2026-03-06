const CATEGORY_KEYWORDS: Record<string, string[]> = {
  cafe: ["cafe", "cafes", "coffee", "espresso", "raf", "brunch"],
  restaurant: ["restaurant", "restaurants", "dinner", "lunch", "food", "eat"],
  bar: ["bar", "bars", "cocktail", "beer", "pub"],
  bakery: ["bakery", "bakeries", "pastry", "croissant", "dessert"],
  coworking: ["coworking", "co-working", "workspace", "workplace"]
};

export type ParsedPrompt = {
  category: keyof typeof CATEGORY_KEYWORDS;
  locationHint?: string;
  queryTerms: string[];
  rawPrompt: string;
  radiusHintMeters?: number;
};

const LOCATION_PATTERN = /\b(?:in|near|around)\s+([\p{L}\d\s,'-]{2,})$/iu;
const RADIUS_PATTERN =
  /\b(?:within|in|around|near|radius)?\s*(\d+(?:[.,]\d+)?)\s*(km|kilometer|kilometers|m|meter|meters)\b/iu;
const STOPWORDS = new Set([
  "nearby",
  "cool",
  "best",
  "good",
  "with",
  "near",
  "around",
  "find",
  "place",
  "places",
  "open",
  "now",
  "top",
  "very",
  "the",
  "and",
  "meter",
  "meters",
  "kilometer",
  "kilometers"
]);

function normalizeRadiusHint(rawValue: string, rawUnit: string): number | undefined {
  const parsedValue = Number(rawValue.replace(",", "."));
  if (!Number.isFinite(parsedValue) || parsedValue <= 0) return undefined;

  const unit = rawUnit.toLowerCase();
  const meters = unit.startsWith("k") ? parsedValue * 1000 : parsedValue;

  const clamped = Math.min(Math.max(meters, 300), 50_000);
  return Math.round(clamped);
}

export function parsePrompt(rawPrompt: string): ParsedPrompt {
  const prompt = rawPrompt.trim();
  const lowercasePrompt = prompt.toLowerCase();

  const matchedCategory =
    (Object.entries(CATEGORY_KEYWORDS).find(([, keywords]) =>
      keywords.some((keyword) => lowercasePrompt.includes(keyword))
    )?.[0] as ParsedPrompt["category"] | undefined) ?? "cafe";

  const locationMatch = prompt.match(LOCATION_PATTERN);
  const locationHint = locationMatch?.[1]?.trim();
  const radiusMatch = prompt.match(RADIUS_PATTERN);
  const radiusHintMeters = radiusMatch
    ? normalizeRadiusHint(radiusMatch[1] ?? "", radiusMatch[2] ?? "")
    : undefined;

  const withoutLocation = locationHint
    ? prompt.slice(0, locationMatch?.index).trim()
    : prompt;
  const withoutRadius = withoutLocation.replace(RADIUS_PATTERN, " ").trim();

  const queryTerms = withoutRadius
    .toLowerCase()
    .replace(/[^\p{L}\d\s]/gu, " ")
    .split(/\s+/)
    .filter((term) => term.length > 2)
    .filter((term) => !STOPWORDS.has(term));

  return {
    category: matchedCategory,
    locationHint,
    queryTerms,
    rawPrompt: prompt,
    radiusHintMeters
  };
}
