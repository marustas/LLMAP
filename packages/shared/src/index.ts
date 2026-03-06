import { z } from "zod";

export const placeSchema = z.object({
  id: z.string(),
  name: z.string(),
  category: z.string(),
  latitude: z.number(),
  longitude: z.number(),
  distanceMeters: z.number().nonnegative().optional(),
  address: z.string().optional(),
  website: z.string().optional(),
  source: z.enum(["osm", "nominatim"])
});

export const promptSearchRequestSchema = z.object({
  prompt: z.string().min(2),
  latitude: z.number().optional(),
  longitude: z.number().optional(),
  radiusMeters: z.number().int().positive().max(50000).default(4000)
});

export const promptSearchResponseSchema = z.object({
  interpretedQuery: z.string(),
  center: z.object({
    latitude: z.number(),
    longitude: z.number(),
    source: z.enum(["device", "geocoded"])
  }),
  places: z.array(placeSchema)
});

export type Place = z.infer<typeof placeSchema>;
export type PromptSearchRequest = z.infer<typeof promptSearchRequestSchema>;
export type PromptSearchResponse = z.infer<typeof promptSearchResponseSchema>;
