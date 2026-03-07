import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

type SearchStore = {
  prompt: string;
  setPrompt: (prompt: string) => void;
  recentPrompts: string[];
  pushRecentPrompt: (prompt: string) => void;
};

const DEFAULT_RECENT_PROMPTS = [
  "Cool cafes nearby",
  "Cafes with Raf coffee in Vilnius",
  "Coworking spaces near me",
];

export const useSearchStore = create<SearchStore>()(
  persist(
    (set) => ({
      prompt: "Cool cafes nearby",
      setPrompt: (prompt) => set({ prompt }),
      recentPrompts: DEFAULT_RECENT_PROMPTS,
      pushRecentPrompt: (prompt) =>
        set((state) => ({
          recentPrompts: [
            prompt,
            ...state.recentPrompts.filter(
              (value) => value.toLowerCase() !== prompt.toLowerCase(),
            ),
          ].slice(0, 8),
        })),
    }),
    {
      name: "llmap-search",
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        recentPrompts: state.recentPrompts,
      }),
    },
  ),
);
