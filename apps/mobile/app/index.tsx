import { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { SafeAreaView } from "react-native-safe-area-context";
import Animated, { FadeInDown, FadeInUp, LinearTransition } from "react-native-reanimated";
import type { Place, PromptSearchRequest } from "@llmap/shared";
import { usePromptSearch } from "@/hooks/usePromptSearch";
import { useDeviceLocation } from "@/hooks/useDeviceLocation";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { useSearchStore } from "@/stores/useSearchStore";
import { useFavoritesStore, type FavoritePlace } from "@/stores/useFavoritesStore";
import { useUiPrefsStore } from "@/stores/useUiPrefsStore";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PlaceDetailsCard } from "@/components/place-details-card";
import { MapToolbar } from "@/components/map-toolbar";
import { ApiError } from "@/lib/api";
import { cn } from "@/lib/cn";

type MapLibreModule = typeof import("@maplibre/maplibre-react-native").default;
const MapLibreGL: MapLibreModule | null =
  Platform.OS === "web" ? null : require("@maplibre/maplibre-react-native").default;

const FALLBACK_CENTER = {
  latitude: 54.6872,
  longitude: 25.2797
};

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

const VIEW_MODE_OPTIONS = [
  { label: "Map", value: "map" },
  { label: "List", value: "list" }
] as const;

const MAP_STYLES = [
  { label: "Classic", style: "https://demotiles.maplibre.org/style.json" },
  { label: "Voyager", style: "https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json" },
  { label: "Dark", style: "https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json" }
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

function buildDirectionsUrl(latitude: number, longitude: number, name: string): string {
  const encodedName = encodeURIComponent(name);
  if (Platform.OS === "ios") {
    return `http://maps.apple.com/?daddr=${latitude},${longitude}&q=${encodedName}`;
  }

  if (Platform.OS === "android") {
    return `geo:0,0?q=${latitude},${longitude}(${encodedName})`;
  }

  return `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`;
}

function buildPromptSuggestions(currentPrompt: string): string[] {
  const normalized = currentPrompt.trim().toLowerCase();
  if (!normalized) {
    return [
      "Specialty coffee nearby",
      "Pet-friendly cafes near me",
      "Cozy brunch places around me"
    ];
  }

  if (normalized.includes("cafe") || normalized.includes("coffee")) {
    return [
      `${currentPrompt} open now`,
      `${currentPrompt} with outdoor seating`,
      "Specialty coffee and pastries nearby"
    ];
  }

  if (normalized.includes("restaurant") || normalized.includes("food")) {
    return [
      `${currentPrompt} with vegetarian options`,
      `${currentPrompt} highly rated`,
      "Casual dinner spots nearby"
    ];
  }

  return [
    `${currentPrompt} open now`,
    `${currentPrompt} top rated`,
    `${currentPrompt} with free wifi`
  ];
}

function haversineMeters(
  from: { latitude: number; longitude: number },
  to: { latitude: number; longitude: number }
): number {
  const toRadians = (value: number) => (value * Math.PI) / 180;
  const earthRadius = 6371000;

  const dLat = toRadians(to.latitude - from.latitude);
  const dLon = toRadians(to.longitude - from.longitude);
  const lat1 = toRadians(from.latitude);
  const lat2 = toRadians(to.latitude);

  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);

  return 2 * earthRadius * Math.asin(Math.sqrt(h));
}

function clampRadius(meters: number): number {
  return Math.max(300, Math.min(50000, Math.round(meters)));
}

export default function HomeScreen() {
  const { prompt, setPrompt, recentPrompts, pushRecentPrompt } = useSearchStore();
  const { favorites, toggleFavorite, isFavorite } = useFavoritesStore();
  const {
    radiusMeters,
    sortMode,
    viewMode,
    mapStyleIndex,
    setRadiusMeters,
    setSortMode,
    setViewMode,
    setMapStyleIndex
  } = useUiPrefsStore();
  const location = useDeviceLocation();

  const [requestPayload, setRequestPayload] = useState<PromptSearchRequest | null>(null);
  const [selectedPlaceId, setSelectedPlaceId] = useState<string | null>(null);
  const [preferMapCenter, setPreferMapCenter] = useState(false);
  const [retryAfterSec, setRetryAfterSec] = useState<number | null>(null);
  const [cameraCenter, setCameraCenter] = useState<[number, number]>([
    FALLBACK_CENTER.longitude,
    FALLBACK_CENTER.latitude
  ]);

  const mapViewRef = useRef<any>(null);
  const cameraRef = useRef<any>(null);

  const searchQuery = usePromptSearch(requestPayload);
  const debouncedPrompt = useDebouncedValue(prompt.trim(), 500);
  const suggestedPrompts = useMemo(() => buildPromptSuggestions(prompt), [prompt]);
  const activeMapStyle = MAP_STYLES[mapStyleIndex % MAP_STYLES.length] ?? MAP_STYLES[0];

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
    () => {
      if (preferMapCenter) return undefined;
      return places.find((place) => place.id === selectedPlaceId) ?? places[0];
    },
    [places, preferMapCenter, selectedPlaceId]
  );

  useEffect(() => {
    if (!places.length) {
      setSelectedPlaceId(null);
      return;
    }

    if (preferMapCenter) return;

    if (selectedPlaceId && places.some((place) => place.id === selectedPlaceId)) {
      return;
    }

    setSelectedPlaceId(places[0].id);
  }, [places, preferMapCenter, selectedPlaceId]);

  const cameraCenterCoordinate = useMemo(
    () =>
      selectedPlace
        ? ([selectedPlace.longitude, selectedPlace.latitude] as [number, number])
        : ([center.longitude, center.latitude] as [number, number]),
    [center.longitude, center.latitude, selectedPlace]
  );

  useEffect(() => {
    setCameraCenter(cameraCenterCoordinate);
  }, [cameraCenterCoordinate]);

  const placesGeoJson = useMemo(
    () => ({
      type: "FeatureCollection",
      features: places.map((place) => ({
        type: "Feature",
        geometry: {
          type: "Point",
          coordinates: [place.longitude, place.latitude]
        },
        properties: {
          placeId: place.id,
          name: place.name
        }
      }))
    }),
    [places]
  );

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

    setPreferMapCenter(false);
    setSelectedPlaceId(null);
    setRequestPayload((current) => (isSamePayload(current, payload) ? current : payload));
  }, [debouncedPrompt, radiusMeters, location.latitude, location.longitude]);

  useEffect(() => {
    if (!searchQuery.error) {
      setRetryAfterSec(null);
      return;
    }

    if (searchQuery.error instanceof ApiError && searchQuery.error.status === 429) {
      setRetryAfterSec(searchQuery.error.retryAfterSec ?? 20);
      return;
    }

    setRetryAfterSec(null);
  }, [searchQuery.error]);

  useEffect(() => {
    if (!retryAfterSec || retryAfterSec <= 0) return;

    const intervalId = setInterval(() => {
      setRetryAfterSec((current) => {
        if (!current || current <= 1) return null;
        return current - 1;
      });
    }, 1000);

    return () => clearInterval(intervalId);
  }, [retryAfterSec]);

  async function onSearch() {
    if (retryAfterSec && retryAfterSec > 0) return;

    const payload = buildPayload(prompt);
    if (!payload) return;

    pushRecentPrompt(payload.prompt);

    if (isSamePayload(requestPayload, payload)) {
      await searchQuery.refetch();
      return;
    }

    setPreferMapCenter(false);
    setSelectedPlaceId(null);
    setRequestPayload(payload);
  }

  async function openExternalUrl(url: string, fallbackMessage: string) {
    try {
      const canOpen = await Linking.canOpenURL(url);
      if (!canOpen) {
        Alert.alert("Cannot open link", fallbackMessage);
        return;
      }

      await Linking.openURL(url);
    } catch {
      Alert.alert("Cannot open link", fallbackMessage);
    }
  }

  async function onDirectionsFor(place: Place | undefined) {
    if (!place) return;
    const url = buildDirectionsUrl(place.latitude, place.longitude, place.name);
    await openExternalUrl(url, "No maps app was available for this device.");
  }

  async function onWebsiteFor(place: Place | undefined) {
    if (!place) return;
    const url = normalizeWebsiteUrl(place.website);

    if (!url) {
      Alert.alert("No website", "This place does not have a website listed.");
      return;
    }

    await openExternalUrl(url, "Could not open the website link.");
  }

  function onFavoriteToggle() {
    if (!selectedPlace) return;
    setPreferMapCenter(false);
    toggleFavorite({
      id: selectedPlace.id,
      name: selectedPlace.name,
      category: selectedPlace.category,
      address: selectedPlace.address,
      latitude: selectedPlace.latitude,
      longitude: selectedPlace.longitude,
      website: selectedPlace.website,
      source: selectedPlace.source
    });
  }

  function onFavoritePress(favorite: FavoritePlace) {
    setPrompt(favorite.name);
    const payload = buildPayload(favorite.name);
    if (!payload) return;

    setViewMode("map");
    setPreferMapCenter(false);
    setSelectedPlaceId(null);
    setRequestPayload(payload);
  }

  function onFocusPlace(placeId: string) {
    setPreferMapCenter(false);
    setSelectedPlaceId(placeId);
    setViewMode("map");
  }

  function onSuggestedPromptPress(suggestedPrompt: string) {
    if (retryAfterSec && retryAfterSec > 0) return;

    setPrompt(suggestedPrompt);
    const payload = buildPayload(suggestedPrompt);
    if (!payload) return;

    setPreferMapCenter(false);
    setSelectedPlaceId(null);
    setRequestPayload(payload);
  }

  function onCycleMapStyle() {
    const currentIndex = mapStyleIndex % MAP_STYLES.length;
    setMapStyleIndex((currentIndex + 1) % MAP_STYLES.length);
  }

  function onRecenter() {
    setViewMode("map");
    setPreferMapCenter(true);
    setSelectedPlaceId(null);
  }

  function onMapCameraChanged(event: {
    properties?: {
      center?: [number, number];
    };
  }) {
    const centerFromMap = event.properties?.center;
    if (!centerFromMap || centerFromMap.length !== 2) return;
    setCameraCenter(centerFromMap);
  }

  async function onSearchArea() {
    if (retryAfterSec && retryAfterSec > 0) return;

    const payload = buildPayload(prompt);
    if (!payload) return;

    let centerLatitude = cameraCenter[1];
    let centerLongitude = cameraCenter[0];
    let areaRadiusMeters = radiusMeters;

    try {
      const bounds = await (mapViewRef.current as any)?.getVisibleBounds?.();
      if (bounds && bounds.length === 2) {
        const first = bounds[0];
        const second = bounds[1];

        const minLat = Math.min(first[1], second[1]);
        const maxLat = Math.max(first[1], second[1]);
        const minLng = Math.min(first[0], second[0]);
        const maxLng = Math.max(first[0], second[0]);

        centerLatitude = (minLat + maxLat) / 2;
        centerLongitude = (minLng + maxLng) / 2;
        areaRadiusMeters = clampRadius(
          haversineMeters(
            { latitude: centerLatitude, longitude: centerLongitude },
            { latitude: maxLat, longitude: maxLng }
          )
        );
      }
    } catch {
      // Bounds are optional; fallback to current camera center and selected radius.
    }

    const searchPayload: PromptSearchRequest = {
      ...payload,
      latitude: centerLatitude,
      longitude: centerLongitude,
      radiusMeters: areaRadiusMeters
    };

    setPreferMapCenter(true);
    setSelectedPlaceId(null);
    setRequestPayload(searchPayload);
  }

  function onMapSourcePress(event: {
    features?: Array<{
      geometry?: { coordinates?: [number, number] };
      properties?: Record<string, unknown>;
    }>;
  }) {
    const pressedFeature = event.features?.[0];
    if (!pressedFeature) return;

    const properties = pressedFeature.properties ?? {};
    const coordinates = pressedFeature.geometry?.coordinates;
    if (!coordinates) return;

    const isCluster = Boolean(properties.cluster);
    if (isCluster) {
      cameraRef.current?.setCamera({
        centerCoordinate: coordinates,
        zoomLevel: 14,
        animationDuration: 350
      });
      setPreferMapCenter(true);
      setSelectedPlaceId(null);
      return;
    }

    const placeId = properties.placeId;
    if (typeof placeId === "string") {
      setPreferMapCenter(false);
      setSelectedPlaceId(placeId);
    }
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
        <Animated.View entering={FadeInUp.duration(500)} className="mb-4">
          <Text className="text-3xl font-bold text-white">Prompt your next spot</Text>
          <Text className="mt-1 text-sm text-muted">
            Type naturally: "Cool cafes nearby" or "Raf coffee in Vilnius".
          </Text>
        </Animated.View>

        <Animated.View entering={FadeInUp.duration(550).delay(80)}>
          <Card className="mb-4 p-3">
            <Input value={prompt} onChangeText={setPrompt} placeholder="Find cozy cafes with wifi" />

            <View className="mt-3 flex-row gap-2">
              {RADIUS_OPTIONS.map((option) => (
                <Pressable
                  key={option.meters}
                  onPress={() => setRadiusMeters(option.meters)}
                  className={cn(
                    "rounded-full border px-3 py-1.5",
                    radiusMeters === option.meters ? "border-accent bg-accent/20" : "border-border bg-surface"
                  )}
                >
                  <Text
                    className={cn(
                      "text-xs font-medium",
                      radiusMeters === option.meters ? "text-accent" : "text-muted"
                    )}
                  >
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
                    "rounded-full border px-3 py-1.5",
                    sortMode === option.value ? "border-[#FFD166] bg-[#FFD166]/15" : "border-border bg-surface"
                  )}
                >
                  <Text
                    className={cn(
                      "text-xs font-medium",
                      sortMode === option.value ? "text-[#FFD166]" : "text-muted"
                    )}
                  >
                    {option.label}
                  </Text>
                </Pressable>
              ))}
            </View>

            <View className="mt-3 flex-row gap-2">
              {VIEW_MODE_OPTIONS.map((option) => (
                <Pressable
                  key={option.value}
                  onPress={() => setViewMode(option.value)}
                  className={cn(
                    "rounded-full border px-3 py-1.5",
                    viewMode === option.value ? "border-white bg-white/10" : "border-border bg-surface"
                  )}
                >
                  <Text
                    className={cn(
                      "text-xs font-medium",
                      viewMode === option.value ? "text-white" : "text-muted"
                    )}
                  >
                    {option.label}
                  </Text>
                </Pressable>
              ))}
            </View>

            <View className="mt-3 flex-row gap-2">
              <Button
                className="flex-1"
                label={searchQuery.isFetching ? "Searching..." : "Search with prompt"}
                onPress={onSearch}
                disabled={searchQuery.isFetching || prompt.trim().length < 3 || Boolean(retryAfterSec)}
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
        </Animated.View>

        <Animated.View entering={FadeInDown.duration(450).delay(120)}>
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
        </Animated.View>

        {favorites.length ? (
          <Animated.ScrollView
            entering={FadeInDown.duration(450).delay(160)}
            horizontal
            showsHorizontalScrollIndicator={false}
            className="mb-3"
            contentContainerStyle={{ gap: 8 }}
          >
            {favorites.slice(0, 10).map((favorite, index) => (
              <Animated.View
                key={favorite.id}
                entering={FadeInDown.duration(260).delay(70 + index * 35)}
              >
                <Pressable
                  className="rounded-full border border-accent bg-accent/20 px-4 py-2"
                  onPress={() => onFavoritePress(favorite)}
                >
                  <Text className="text-xs font-medium text-accent">{favorite.name}</Text>
                </Pressable>
              </Animated.View>
            ))}
          </Animated.ScrollView>
        ) : null}

        {viewMode === "map" && MapLibreGL ? (
          <Animated.View entering={FadeInDown.duration(500).delay(200)} className="flex-1">
            <Card className="flex-1 overflow-hidden p-0">
              <MapLibreGL.MapView
                ref={mapViewRef}
                style={{ flex: 1 }}
                mapStyle={activeMapStyle.style}
                onCameraChanged={onMapCameraChanged}
              >
                <MapLibreGL.Camera
                  ref={cameraRef}
                  centerCoordinate={cameraCenterCoordinate}
                  zoomLevel={selectedPlace ? 13.6 : 12.8}
                  animationDuration={600}
                  animationMode="flyTo"
                />
                <MapLibreGL.ShapeSource
                  id="places-source"
                  shape={placesGeoJson as never}
                  cluster
                  clusterRadius={50}
                  clusterMaxZoomLevel={14}
                  onPress={onMapSourcePress}
                >
                  <MapLibreGL.CircleLayer
                    id="cluster-layer"
                    filter={["has", "point_count"]}
                    style={{
                      circleColor: "#1B2A40",
                      circleOpacity: 0.92,
                      circleStrokeWidth: 2,
                      circleStrokeColor: "#0ACF83",
                      circleRadius: [
                        "step",
                        ["get", "point_count"],
                        18,
                        10,
                        22,
                        30,
                        26
                      ]
                    }}
                  />
                  <MapLibreGL.SymbolLayer
                    id="cluster-count-layer"
                    filter={["has", "point_count"]}
                    style={{
                      textField: ["get", "point_count_abbreviated"],
                      textColor: "#ffffff",
                      textSize: 12,
                      textAllowOverlap: true
                    }}
                  />
                  <MapLibreGL.CircleLayer
                    id="place-point-layer"
                    filter={["!", ["has", "point_count"]]}
                    style={{
                      circleColor: [
                        "case",
                        ["==", ["get", "placeId"], selectedPlace?.id ?? ""],
                        "#FFD166",
                        "#0ACF83"
                      ],
                      circleRadius: [
                        "case",
                        ["==", ["get", "placeId"], selectedPlace?.id ?? ""],
                        7,
                        5
                      ],
                      circleStrokeWidth: 2,
                      circleStrokeColor: "#ffffff"
                    }}
                  />
                </MapLibreGL.ShapeSource>
              </MapLibreGL.MapView>
              <MapToolbar
                styleLabel={activeMapStyle.label}
                onCycleStyle={onCycleMapStyle}
                onRecenter={onRecenter}
                onSearchArea={onSearchArea}
                searchAreaDisabled={searchQuery.isFetching || prompt.trim().length < 3 || Boolean(retryAfterSec)}
              />
            </Card>
          </Animated.View>
        ) : (
          <Animated.View entering={FadeInDown.duration(350)} layout={LinearTransition.springify().stiffness(180)} className="flex-1">
            <Card className="flex-1 p-2">
              <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingBottom: 10 }}>
                {places.map((place, index) => (
                  <Animated.View key={place.id} entering={FadeInDown.duration(220).delay(index * 25)}>
                    <Pressable
                      onPress={() => setSelectedPlaceId(place.id)}
                      className={cn(
                        "rounded-xl border bg-[#0b1725] p-3",
                        selectedPlace?.id === place.id ? "border-accent" : "border-border"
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
                          variant="secondary"
                          label="Focus map"
                          onPress={() => onFocusPlace(place.id)}
                        />
                        <Button
                          size="sm"
                          className="flex-1"
                          label="Directions"
                          onPress={() => onDirectionsFor(place)}
                        />
                      </View>
                    </Pressable>
                  </Animated.View>
                ))}
              </ScrollView>
            </Card>
          </Animated.View>
        )}

        {selectedPlace ? (
          <Animated.View
            entering={FadeInDown.duration(350)}
            layout={LinearTransition.springify().stiffness(180)}
          >
            <PlaceDetailsCard
              place={selectedPlace}
              onPressDirections={() => onDirectionsFor(selectedPlace)}
              onPressWebsite={() => onWebsiteFor(selectedPlace)}
              onToggleFavorite={onFavoriteToggle}
              isFavorite={isFavorite(selectedPlace.id)}
              websiteDisabled={!normalizeWebsiteUrl(selectedPlace.website)}
            />
          </Animated.View>
        ) : null}

        {viewMode === "map" && places.length ? (
          <Animated.ScrollView
            entering={FadeInDown.duration(300)}
            layout={LinearTransition.springify().stiffness(180)}
            horizontal
            showsHorizontalScrollIndicator={false}
            className="mt-2"
            contentContainerStyle={{ gap: 10, paddingRight: 2 }}
          >
            {places.slice(0, 15).map((place, index) => (
              <Animated.View
                key={place.id}
                entering={FadeInDown.duration(240).delay(40 + index * 28)}
              >
                <Pressable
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
              </Animated.View>
            ))}
          </Animated.ScrollView>
        ) : null}

        <View className="mt-3 mb-2">
          {searchQuery.isFetching ? (
            <View className="flex-row items-center gap-2">
              <ActivityIndicator color="#0ACF83" />
              <Text className="text-sm text-muted">Looking through nearby places...</Text>
            </View>
          ) : null}

          {retryAfterSec ? (
            <Text className="text-sm text-amber-200">
              Rate limit reached. Try again in {retryAfterSec}s.
            </Text>
          ) : searchQuery.error ? (
            <Text className="text-sm text-red-300">
              {searchQuery.error instanceof Error ? searchQuery.error.message : "Search failed"}
            </Text>
          ) : null}

          {!searchQuery.isFetching && searchQuery.isFetched && !searchQuery.error && places.length === 0 ? (
            <Animated.View entering={FadeInDown.duration(300)} className="gap-2">
              <Text className="text-sm text-muted">
                No places found. Try another prompt or increase the radius.
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {suggestedPrompts.map((suggestion) => (
                  <Pressable
                    key={suggestion}
                    onPress={() => onSuggestedPromptPress(suggestion)}
                    className="rounded-full border border-[#FFD166] bg-[#FFD166]/10 px-3 py-2"
                  >
                    <Text className="text-xs font-medium text-[#FFD166]">{suggestion}</Text>
                  </Pressable>
                ))}
              </ScrollView>
            </Animated.View>
          ) : null}

          {searchQuery.data ? (
            <Text className="text-sm text-muted">
              {searchQuery.data.places.length} places found for {searchQuery.data.interpretedQuery} within{" "}
              {formatDistance(radiusMeters)} • sorted by {sortMode} • view {viewMode}
            </Text>
          ) : location.error ? (
            <Text className="text-sm text-muted">{location.error} Include a city in prompt to search anyway.</Text>
          ) : null}
        </View>
      </View>
    </SafeAreaView>
  );
}
