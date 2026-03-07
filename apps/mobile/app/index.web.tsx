import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Linking, Pressable, ScrollView, Text, View } from "react-native";
import type { Place, PromptSearchRequest } from "@llmap/shared";
import { usePromptSearch } from "@/hooks/usePromptSearch";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { useDeviceLocation } from "@/hooks/useDeviceLocation";
import { useSearchStore } from "@/stores/useSearchStore";
import { useFavoritesStore } from "@/stores/useFavoritesStore";
import { useUiPrefsStore } from "@/stores/useUiPrefsStore";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/cn";

const RADIUS_OPTIONS = [
  { label: "1.5 km", meters: 1500 },
  { label: "3 km", meters: 3000 },
  { label: "4.5 km", meters: 4500 },
  { label: "8 km", meters: 8000 }
];

const SORT_OPTIONS = [
  { label: "Smart", value: "smart" },
  { label: "Distance", value: "distance" },
  { label: "Name", value: "name" }
] as const;

function formatDistance(distanceMeters: number | undefined): string {
  if (!distanceMeters || Number.isNaN(distanceMeters)) return "Distance unknown";
  if (distanceMeters < 1000) return `${Math.round(distanceMeters)} m`;
  return `${(distanceMeters / 1000).toFixed(1)} km`;
}

function isSamePayload(a: PromptSearchRequest | null, b: PromptSearchRequest): boolean {
  if (!a) return false;
  return (
    a.prompt === b.prompt &&
    a.latitude === b.latitude &&
    a.longitude === b.longitude &&
    a.radiusMeters === b.radiusMeters
  );
}

function normalizeWebsiteUrl(rawWebsite: string | undefined): string | null {
  if (!rawWebsite) return null;
  const trimmed = rawWebsite.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    return trimmed;
  }

  return `https://${trimmed}`;
}

function buildDirectionsUrl(place: Place): string {
  return `https://www.google.com/maps/search/?api=1&query=${place.latitude},${place.longitude}`;
}

export default function HomeWebScreen() {
  const { prompt, setPrompt, recentPrompts, pushRecentPrompt } = useSearchStore();
  const { favorites, toggleFavorite, isFavorite } = useFavoritesStore();
  const { radiusMeters, sortMode, setRadiusMeters, setSortMode } = useUiPrefsStore();
  const location = useDeviceLocation();

  const [requestPayload, setRequestPayload] = useState<PromptSearchRequest | null>(null);
  const [selectedPlaceId, setSelectedPlaceId] = useState<string | null>(null);

  const debouncedPrompt = useDebouncedValue(prompt.trim(), 500);
  const searchQuery = usePromptSearch(requestPayload);

  const places = useMemo(() => {
    const source = searchQuery.data?.places ?? [];
    if (sortMode === "smart") return source;

    const cloned = [...source];
    if (sortMode === "distance") {
      return cloned.sort((a, b) => {
        const distanceA = a.distanceMeters ?? Number.MAX_SAFE_INTEGER;
        const distanceB = b.distanceMeters ?? Number.MAX_SAFE_INTEGER;
        return distanceA - distanceB;
      });
    }

    return cloned.sort((a, b) => a.name.localeCompare(b.name));
  }, [searchQuery.data?.places, sortMode]);

  const selectedPlace = useMemo(
    () => places.find((place) => place.id === selectedPlaceId) ?? places[0],
    [places, selectedPlaceId]
  );

  useEffect(() => {
    if (!places.length) {
      setSelectedPlaceId(null);
      return;
    }

    if (selectedPlaceId && places.some((place) => place.id === selectedPlaceId)) {
      return;
    }

    setSelectedPlaceId(places[0].id);
  }, [places, selectedPlaceId]);

  function buildPayload(promptValue: string): PromptSearchRequest | null {
    const cleanPrompt = promptValue.trim();
    if (cleanPrompt.length < 3) return null;

    return {
      prompt: cleanPrompt,
      latitude: location.latitude,
      longitude: location.longitude,
      radiusMeters
    };
  }

  useEffect(() => {
    const payload = buildPayload(debouncedPrompt);
    if (!payload) return;

    setSelectedPlaceId(null);
    setRequestPayload((current) => (isSamePayload(current, payload) ? current : payload));
  }, [debouncedPrompt, location.latitude, location.longitude, radiusMeters]);

  async function onSearch() {
    const payload = buildPayload(prompt);
    if (!payload) return;

    pushRecentPrompt(payload.prompt);

    if (isSamePayload(requestPayload, payload)) {
      await searchQuery.refetch();
      return;
    }

    setSelectedPlaceId(null);
    setRequestPayload(payload);
  }

  async function onOpenWebsite(place: Place) {
    const url = normalizeWebsiteUrl(place.website);
    if (!url) return;
    await Linking.openURL(url);
  }

  async function onDirections(place: Place) {
    await Linking.openURL(buildDirectionsUrl(place));
  }

  return (
    <View className="flex-1 bg-background px-4 py-4">
      <Text className="text-3xl font-bold text-white">LLMAP Web</Text>
      <Text className="mt-1 text-sm text-muted">Prompt-first nearby place search (list mode on web).</Text>
      <View className="mt-3 flex-row items-center gap-2">
        {location.loading ? <ActivityIndicator color="#0ACF83" /> : null}
        {location.latitude !== undefined && location.longitude !== undefined ? (
          <Text className="text-xs text-accent">Location ready: nearby searches will use your current position.</Text>
        ) : location.error ? (
          <>
            <Text className="text-xs text-amber-200">
              Browser location unavailable. Include a city in your prompt, or enable location.
            </Text>
            <Button size="sm" variant="secondary" label="Enable Location" onPress={location.refreshLocation} />
          </>
        ) : (
          <Text className="text-xs text-muted">Detecting your location for nearby results...</Text>
        )}
      </View>

      <Card className="mt-4 p-3">
        <Input value={prompt} onChangeText={setPrompt} placeholder="Try: Cafes with Raf coffee in Vilnius" />

        <View className="mt-3 flex-row gap-2">
          {RADIUS_OPTIONS.map((option) => (
            <Pressable
              key={option.meters}
              onPress={() => setRadiusMeters(option.meters)}
              className={cn(
                "self-start rounded-full border px-3 py-1.5 transition-colors duration-150 focus-visible:border-accent focus-visible:outline-none",
                radiusMeters === option.meters
                  ? "border-accent bg-accent/20"
                  : "border-border bg-surface hover:border-accent/70 hover:bg-[#10263b]"
              )}
            >
              <Text className={cn("text-xs font-medium", radiusMeters === option.meters ? "text-accent" : "text-muted")}>
                {option.label}
              </Text>
            </Pressable>
          ))}
        </View>

        <View className="mt-3 flex-row gap-2">
          {SORT_OPTIONS.map((option) => (
            <Pressable
              key={option.value}
              onPress={() => setSortMode(option.value)}
              className={cn(
                "self-start rounded-full border px-3 py-1.5 transition-colors duration-150 focus-visible:border-[#FFD166] focus-visible:outline-none",
                sortMode === option.value
                  ? "border-[#FFD166] bg-[#FFD166]/15"
                  : "border-border bg-surface hover:border-[#FFD166]/60 hover:bg-[#2a2516]"
              )}
            >
              <Text className={cn("text-xs font-medium", sortMode === option.value ? "text-[#FFD166]" : "text-muted")}>
                {option.label}
              </Text>
            </Pressable>
          ))}
        </View>

        <View className="mt-3 flex-row gap-2">
          <Button
            className="flex-1"
            label={searchQuery.isFetching ? "Searching..." : "Search"}
            onPress={onSearch}
            disabled={searchQuery.isFetching || prompt.trim().length < 3 || location.loading}
          />
          <Button
            className="px-4"
            label="Clear"
            variant="secondary"
            onPress={() => {
              setPrompt("");
              setSelectedPlaceId(null);
              setRequestPayload(null);
            }}
          />
        </View>
      </Card>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        className="mt-3"
        contentContainerStyle={{ gap: 8, alignItems: "flex-start" }}
      >
        {recentPrompts.map((item) => (
          <Pressable
            key={item}
            className="self-start rounded-full border border-border bg-surface px-4 py-2 transition-colors duration-150 hover:border-accent/70 hover:bg-[#10263b] focus-visible:border-accent focus-visible:outline-none"
            onPress={() => setPrompt(item)}
          >
            <Text className="text-xs text-white">{item}</Text>
          </Pressable>
        ))}
      </ScrollView>

      {favorites.length ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          className="mt-3"
          contentContainerStyle={{ gap: 8, alignItems: "flex-start" }}
        >
          {favorites.slice(0, 12).map((favorite) => (
            <Pressable
              key={favorite.id}
              className="self-start rounded-full border border-accent bg-accent/20 px-4 py-2 transition-colors duration-150 hover:bg-accent/30 focus-visible:bg-accent/30 focus-visible:outline-none"
              onPress={() => setPrompt(favorite.name)}
            >
              <Text className="text-xs font-medium text-accent">{favorite.name}</Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}

      <Card className="mt-3 flex-1 p-2">
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingBottom: 10 }}>
          {places.map((place) => (
            <Pressable
              key={place.id}
              onPress={() => setSelectedPlaceId(place.id)}
              className={cn(
                "rounded-xl border bg-[#0b1725] p-3 transition-colors duration-150 focus-visible:outline-none",
                selectedPlace?.id === place.id
                  ? "border-accent"
                  : "border-border hover:border-accent/70 hover:bg-[#10263b] focus-visible:border-accent"
              )}
            >
              <Text className="text-sm font-semibold text-white" numberOfLines={1}>
                {place.name}
              </Text>
              <Text className="mt-1 text-xs text-muted" numberOfLines={1}>
                {place.category} • {formatDistance(place.distanceMeters)}
              </Text>
              <Text className="mt-1 text-xs text-muted" numberOfLines={2}>
                {place.address ?? "No address available"}
              </Text>

              <View className="mt-2 flex-row gap-2">
                <Button
                  size="sm"
                  className="flex-1"
                  variant={isFavorite(place.id) ? "default" : "secondary"}
                  label={isFavorite(place.id) ? "Saved" : "Save"}
                  onPress={() =>
                    toggleFavorite({
                      id: place.id,
                      name: place.name,
                      category: place.category,
                      address: place.address,
                      latitude: place.latitude,
                      longitude: place.longitude,
                      website: place.website,
                      source: place.source
                    })
                  }
                />
                <Button
                  size="sm"
                  className="flex-1"
                  label="Directions"
                  onPress={() => onDirections(place)}
                />
                <Button
                  size="sm"
                  className="flex-1"
                  variant="secondary"
                  label={normalizeWebsiteUrl(place.website) ? "Website" : "No Website"}
                  disabled={!normalizeWebsiteUrl(place.website)}
                  onPress={() => onOpenWebsite(place)}
                />
              </View>
            </Pressable>
          ))}

          {!searchQuery.isFetching && searchQuery.isFetched && !searchQuery.error && places.length === 0 ? (
            <Text className="text-sm text-muted">No places found. Try another prompt.</Text>
          ) : null}
        </ScrollView>
      </Card>

      <View className="mt-3">
        {searchQuery.error ? (
          <Text className="text-sm text-red-300">
            {searchQuery.error instanceof Error ? searchQuery.error.message : "Search failed"}
          </Text>
        ) : null}
        {searchQuery.error instanceof Error && searchQuery.error.message.includes("Location is required") ? (
          <Text className="mt-1 text-sm text-amber-200">
            Tip: enable location for nearby prompts, or include a city like "in Vilnius".
          </Text>
        ) : null}

        {searchQuery.data ? (
          <Text className="text-sm text-muted">
            {searchQuery.data.places.length} places found for {searchQuery.data.interpretedQuery}
          </Text>
        ) : null}
      </View>
    </View>
  );
}
