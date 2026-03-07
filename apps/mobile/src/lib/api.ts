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

type SearchApiErrorResponse = {
  error?: string;
  retryAfterSec?: number;
};

export class ApiError extends Error {
  status: number;
  retryAfterSec?: number;

  constructor(message: string, status: number, retryAfterSec?: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.retryAfterSec = retryAfterSec;
  }
}

export async function searchPlacesByPrompt(payload: PromptSearchRequest): Promise<PromptSearchResponse> {
  const response = await fetch(`${API_BASE_URL}/search`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify(payload)
  });

  if (!response.ok) {
    const errorBody = (await response.json().catch(() => null)) as SearchApiErrorResponse | null;
    throw new ApiError(
      errorBody?.error ?? "Search failed",
      response.status,
      errorBody?.retryAfterSec
    );
  }

  const data = await response.json();
  return promptSearchResponseSchema.parse(data);
}
