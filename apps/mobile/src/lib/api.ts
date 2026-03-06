import { Platform } from "react-native";
import {
  promptSearchResponseSchema,
  type PromptSearchRequest,
  type PromptSearchResponse
} from "@llmap/shared";

function resolveApiBaseUrl() {
  if (process.env.EXPO_PUBLIC_API_URL) {
    return process.env.EXPO_PUBLIC_API_URL;
  }

  if (Platform.OS === "android") {
    return "http://10.0.2.2:8787";
  }

  return "http://localhost:8787";
}

const API_BASE_URL = resolveApiBaseUrl();

export async function searchPlacesByPrompt(payload: PromptSearchRequest): Promise<PromptSearchResponse> {
  const response = await fetch(`${API_BASE_URL}/search`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify(payload)
  });

  if (!response.ok) {
    const errorBody = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(errorBody?.error ?? "Search failed");
  }

  const data = await response.json();
  return promptSearchResponseSchema.parse(data);
}
