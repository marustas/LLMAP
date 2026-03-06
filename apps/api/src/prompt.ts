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
};

const LOCATION_PATTERN = /\b(?:in|near|around)\s+([\p{L}\d\s,'-]{2,})$/iu;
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
  "and"
]);

export function parsePrompt(rawPrompt: string): ParsedPrompt {
  const prompt = rawPrompt.trim();
  const lowercasePrompt = prompt.toLowerCase();

  const matchedCategory =
    (Object.entries(CATEGORY_KEYWORDS).find(([, keywords]) =>
      keywords.some((keyword) => lowercasePrompt.includes(keyword))
    )?.[0] as ParsedPrompt["category"] | undefined) ?? "cafe";

  const locationMatch = prompt.match(LOCATION_PATTERN);
  const locationHint = locationMatch?.[1]?.trim();

  const withoutLocation = locationHint
    ? prompt.slice(0, locationMatch?.index).trim()
    : prompt;

  const queryTerms = withoutLocation
    .toLowerCase()
    .replace(/[^\p{L}\d\s]/gu, " ")
    .split(/\s+/)
    .filter((term) => term.length > 2)
    .filter((term) => !STOPWORDS.has(term));

  return {
    category: matchedCategory,
    locationHint,
    queryTerms,
    rawPrompt: prompt
  };
}
