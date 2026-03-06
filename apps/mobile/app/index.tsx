import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  View
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import MapLibreGL from "@maplibre/maplibre-react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { PromptSearchRequest } from "@llmap/shared";
import { usePromptSearch } from "@/hooks/usePromptSearch";
import { useDeviceLocation } from "@/hooks/useDeviceLocation";
import { useSearchStore } from "@/stores/useSearchStore";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/cn";

const FALLBACK_CENTER = {
  latitude: 54.6872,
  longitude: 25.2797
};

function formatDistance(distanceMeters: number | undefined): string {
  if (!distanceMeters || Number.isNaN(distanceMeters)) return "Distance unknown";
  if (distanceMeters < 1000) return `${Math.round(distanceMeters)} m`;
  return `${(distanceMeters / 1000).toFixed(1)} km`;
}

export default function HomeScreen() {
  const { prompt, setPrompt, recentPrompts, pushRecentPrompt } = useSearchStore();
  const location = useDeviceLocation();
  const [requestPayload, setRequestPayload] = useState<PromptSearchRequest | null>(null);
  const [selectedPlaceId, setSelectedPlaceId] = useState<string | null>(null);
  const searchQuery = usePromptSearch(requestPayload);
  const places = searchQuery.data?.places ?? [];

  const center = useMemo(() => {
    if (searchQuery.data?.center) {
      return {
        latitude: searchQuery.data.center.latitude,
        longitude: searchQuery.data.center.longitude
      };
    }

    if (location.latitude && location.longitude) {
      return { latitude: location.latitude, longitude: location.longitude };
    }

    return FALLBACK_CENTER;
  }, [location.latitude, location.longitude, searchQuery.data?.center]);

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

  const cameraCenterCoordinate = useMemo(
    () =>
      selectedPlace
        ? ([selectedPlace.longitude, selectedPlace.latitude] as [number, number])
        : ([center.longitude, center.latitude] as [number, number]),
    [center.longitude, center.latitude, selectedPlace]
  );

  async function onSearch() {
    const cleanPrompt = prompt.trim();
    if (!cleanPrompt) return;

    pushRecentPrompt(cleanPrompt);

    const payload: PromptSearchRequest = {
      prompt: cleanPrompt,
      latitude: location.latitude,
      longitude: location.longitude,
      radiusMeters: 4500
    };

    if (
      requestPayload &&
      requestPayload.prompt === payload.prompt &&
      requestPayload.latitude === payload.latitude &&
      requestPayload.longitude === payload.longitude &&
      requestPayload.radiusMeters === payload.radiusMeters
    ) {
      await searchQuery.refetch();
      return;
    }

    setSelectedPlaceId(null);
    setRequestPayload(payload);
  }

  return (
    <SafeAreaView className="flex-1 bg-background">
      <LinearGradient
        colors={["#0C1624", "#060D16", "#04070D"]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        className="absolute inset-0"
      />

      <View className="flex-1 px-4 pt-2">
        <View className="mb-4">
          <Text className="text-3xl font-bold text-white">Prompt your next spot</Text>
          <Text className="mt-1 text-sm text-muted">
            Type naturally: "Cool cafes nearby" or "Raf coffee in Vilnius".
          </Text>
        </View>

        <Card className="mb-4 p-3">
          <Input value={prompt} onChangeText={setPrompt} placeholder="Find cozy cafes with wifi" />
          <View className="mt-3 flex-row gap-2">
            <Button
              className="flex-1"
              label={searchQuery.isFetching ? "Searching..." : "Search with prompt"}
              onPress={onSearch}
              disabled={searchQuery.isFetching}
            />
            <Button
              className="px-4"
              label="Clear"
              variant="secondary"
              onPress={() => setPrompt("")}
            />
          </View>
        </Card>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mb-3" contentContainerStyle={{ gap: 8 }}>
          {recentPrompts.map((item) => (
            <Pressable
              key={item}
              className="rounded-full border border-border bg-surface px-4 py-2"
              onPress={() => setPrompt(item)}
            >
              <Text className="text-xs text-white">{item}</Text>
            </Pressable>
          ))}
        </ScrollView>

        <Card className="flex-1 overflow-hidden p-0">
          <MapLibreGL.MapView style={{ flex: 1 }} mapStyle="https://demotiles.maplibre.org/style.json">
            <MapLibreGL.Camera
              centerCoordinate={cameraCenterCoordinate}
              zoomLevel={selectedPlace ? 13.6 : 12.8}
              animationDuration={600}
              animationMode="flyTo"
            />
            {places.map((place) => (
              <MapLibreGL.PointAnnotation
                key={place.id}
                id={place.id}
                coordinate={[place.longitude, place.latitude]}
                title={place.name}
                onSelected={() => setSelectedPlaceId(place.id)}
              >
                <View
                  className={cn(
                    "rounded-full border-2 border-white",
                    selectedPlace?.id === place.id ? "h-4 w-4 bg-[#FFD166]" : "h-3.5 w-3.5 bg-accent"
                  )}
                />
              </MapLibreGL.PointAnnotation>
            ))}
          </MapLibreGL.MapView>
        </Card>

        {places.length ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            className="mt-3"
            contentContainerStyle={{ gap: 10, paddingRight: 2 }}
          >
            {places.slice(0, 15).map((place) => (
              <Pressable
                key={place.id}
                onPress={() => setSelectedPlaceId(place.id)}
                className={cn(
                  "w-64 rounded-2xl border bg-surface p-3",
                  selectedPlace?.id === place.id ? "border-accent" : "border-border"
                )}
              >
                <Text className="text-sm font-semibold text-white" numberOfLines={1}>
                  {place.name}
                </Text>
                <Text className="mt-1 text-xs text-muted" numberOfLines={1}>
                  {place.category} • {formatDistance(place.distanceMeters)}
                </Text>
                <Text className="mt-2 text-xs text-muted" numberOfLines={2}>
                  {place.address ?? "No address available"}
                </Text>
                <View className="mt-2 self-start rounded-full border border-border px-2 py-1">
                  <Text className="text-[10px] font-medium uppercase tracking-wide text-muted">
                    {place.source}
                  </Text>
                </View>
              </Pressable>
            ))}
          </ScrollView>
        ) : null}

        <View className="mt-3 mb-2">
          {searchQuery.isFetching ? (
            <View className="flex-row items-center gap-2">
              <ActivityIndicator color="#0ACF83" />
              <Text className="text-sm text-muted">Looking through nearby places...</Text>
            </View>
          ) : null}

          {searchQuery.error ? (
            <Text className="text-sm text-red-300">
              {searchQuery.error instanceof Error ? searchQuery.error.message : "Search failed"}
            </Text>
          ) : null}

          {searchQuery.data ? (
            <Text className="text-sm text-muted">
              {searchQuery.data.places.length} places found for {searchQuery.data.interpretedQuery}
            </Text>
          ) : location.error ? (
            <Text className="text-sm text-muted">{location.error} Include a city in prompt to search anyway.</Text>
          ) : null}
        </View>
      </View>
    </SafeAreaView>
  );
}
