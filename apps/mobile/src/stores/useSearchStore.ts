import { create } from "zustand";

type SearchStore = {
  prompt: string;
  setPrompt: (prompt: string) => void;
  recentPrompts: string[];
  pushRecentPrompt: (prompt: string) => void;
};

export const useSearchStore = create<SearchStore>((set) => ({
  prompt: "Cool cafes nearby",
  setPrompt: (prompt) => set({ prompt }),
  recentPrompts: [
    "Cool cafes nearby",
    "Cafes with Raf coffee in Vilnius",
    "Coworking spaces near me"
  ],
  pushRecentPrompt: (prompt) =>
    set((state) => ({
      recentPrompts: [prompt, ...state.recentPrompts.filter((value) => value !== prompt)].slice(0, 5)
    }))
}));
