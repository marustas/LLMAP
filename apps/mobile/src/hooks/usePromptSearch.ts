import type { PromptSearchRequest } from "@llmap/shared";
import { useQuery } from "@tanstack/react-query";
import { searchPlacesByPrompt } from "@/lib/api";

export function usePromptSearch(request: PromptSearchRequest | null) {
  return useQuery({
    queryKey: ["prompt-search", request],
    queryFn: () => {
      if (!request) {
        throw new Error("Missing search request payload");
      }

      return searchPlacesByPrompt(request);
    },
    enabled: Boolean(request)
  });
}
