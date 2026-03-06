import { cors } from "hono/cors";
import { Hono } from "hono";
import { serve } from "@hono/node-server";
import {
  promptSearchRequestSchema,
  promptSearchResponseSchema
} from "@llmap/shared";
import { searchByPrompt } from "./search";
import { consumeSearchRateLimit } from "./rate-limit";

const app = new Hono();

app.use("*", cors({ origin: process.env.CORS_ORIGIN ?? "*" }));

const searchRateLimitMax = Number(process.env.SEARCH_RATE_LIMIT_MAX ?? 40);
const searchRateLimitWindowMs = Number(process.env.SEARCH_RATE_LIMIT_WINDOW_MS ?? 60_000);

app.get("/health", (c) => c.json({ ok: true, service: "llmap-api" }));

app.post("/search", async (c) => {
  try {
    const rateLimit = consumeSearchRateLimit({
      c,
      maxRequests: searchRateLimitMax,
      windowMs: searchRateLimitWindowMs
    });

    if (!rateLimit.allowed) {
      c.header("Retry-After", String(rateLimit.retryAfterSec));
      return c.json(
        {
          error: "Rate limit exceeded. Please retry later.",
          retryAfterSec: rateLimit.retryAfterSec
        },
        429
      );
    }

    const body = await c.req.json();
    const parsedRequest = promptSearchRequestSchema.safeParse(body);

    if (!parsedRequest.success) {
      return c.json(
        {
          error: "Invalid request payload",
          details: parsedRequest.error.flatten()
        },
        400
      );
    }

    const result = await searchByPrompt({
      ...parsedRequest.data,
      contact: process.env.OSM_CONTACT
    });

    const validatedResponse = promptSearchResponseSchema.parse(result);
    return c.json(validatedResponse);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return c.json({ error: message }, 500);
  }
});

const port = Number(process.env.PORT ?? 8787);

if ((import.meta as ImportMeta & { main?: boolean }).main) {
  serve({ fetch: app.fetch, port });

  console.log(`LLMAP API running at http://localhost:${port}`);
}

export default app;
