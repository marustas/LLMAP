import { useMutation } from "@tanstack/react-query";
import { searchPlacesByPrompt } from "@/lib/api";

export function usePromptSearch() {
  return useMutation({
    mutationFn: searchPlacesByPrompt
  });
}
