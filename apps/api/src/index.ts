import { cors } from "hono/cors";
import { Hono } from "hono";
import { serve } from "@hono/node-server";
import {
  promptSearchRequestSchema,
  promptSearchResponseSchema
} from "@llmap/shared";
import { searchByPrompt } from "./search";

const app = new Hono();

app.use("*", cors({ origin: process.env.CORS_ORIGIN ?? "*" }));

app.get("/health", (c) => c.json({ ok: true, service: "llmap-api" }));

app.post("/search", async (c) => {
  try {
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
