import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

type SortMode = "smart" | "distance" | "name";
type ViewMode = "map" | "list";

type UiPrefsStore = {
  radiusMeters: number;
  sortMode: SortMode;
  viewMode: ViewMode;
  mapStyleIndex: number;
  setRadiusMeters: (value: number) => void;
  setSortMode: (value: SortMode) => void;
  setViewMode: (value: ViewMode) => void;
  setMapStyleIndex: (value: number) => void;
};

export const useUiPrefsStore = create<UiPrefsStore>()(
  persist(
    (set) => ({
      radiusMeters: 4500,
      sortMode: "smart",
      viewMode: "map",
      mapStyleIndex: 0,
      setRadiusMeters: (value) => set({ radiusMeters: value }),
      setSortMode: (value) => set({ sortMode: value }),
      setViewMode: (value) => set({ viewMode: value }),
      setMapStyleIndex: (value) => set({ mapStyleIndex: value })
    }),
    {
      name: "llmap-ui-prefs",
      storage: createJSONStorage(() => AsyncStorage)
    }
  )
);
