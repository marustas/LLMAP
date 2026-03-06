import AsyncStorage from "@react-native-async-storage/async-storage";
import type { Place } from "@llmap/shared";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

export type FavoritePlace = Pick<
  Place,
  "id" | "name" | "category" | "address" | "latitude" | "longitude" | "website" | "source"
>;

type FavoritesStore = {
  favorites: FavoritePlace[];
  toggleFavorite: (place: FavoritePlace) => void;
  isFavorite: (id: string) => boolean;
};

export const useFavoritesStore = create<FavoritesStore>()(
  persist(
    (set, get) => ({
      favorites: [],
      toggleFavorite: (place) =>
        set((state) => {
          const alreadySaved = state.favorites.some((item) => item.id === place.id);
          if (alreadySaved) {
            return {
              favorites: state.favorites.filter((item) => item.id !== place.id)
            };
          }

          return {
            favorites: [place, ...state.favorites].slice(0, 50)
          };
        }),
      isFavorite: (id) => get().favorites.some((item) => item.id === id)
    }),
    {
      name: "llmap-favorites",
      storage: createJSONStorage(() => AsyncStorage)
    }
  )
);
