import { useMemo } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  View
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import MapView, { Marker } from "react-native-maps";
import { SafeAreaView } from "react-native-safe-area-context";
import { usePromptSearch } from "@/hooks/usePromptSearch";
import { useDeviceLocation } from "@/hooks/useDeviceLocation";
import { useSearchStore } from "@/stores/useSearchStore";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

const FALLBACK_CENTER = {
  latitude: 54.6872,
  longitude: 25.2797
};

export default function HomeScreen() {
  const { prompt, setPrompt, recentPrompts, pushRecentPrompt } = useSearchStore();
  const location = useDeviceLocation();
  const searchMutation = usePromptSearch();

  const center = useMemo(() => {
    if (searchMutation.data?.center) {
      return {
        latitude: searchMutation.data.center.latitude,
        longitude: searchMutation.data.center.longitude
      };
    }

    if (location.latitude && location.longitude) {
      return { latitude: location.latitude, longitude: location.longitude };
    }

    return FALLBACK_CENTER;
  }, [location.latitude, location.longitude, searchMutation.data?.center]);

  const region = {
    ...center,
    latitudeDelta: 0.07,
    longitudeDelta: 0.07
  };

  async function onSearch() {
    const cleanPrompt = prompt.trim();
    if (!cleanPrompt) return;

    pushRecentPrompt(cleanPrompt);

    await searchMutation.mutateAsync({
      prompt: cleanPrompt,
      latitude: location.latitude,
      longitude: location.longitude,
      radiusMeters: 4500
    });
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
              label={searchMutation.isPending ? "Searching..." : "Search with prompt"}
              onPress={onSearch}
              disabled={searchMutation.isPending}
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
          <MapView style={{ flex: 1 }} initialRegion={region} region={region}>
            {searchMutation.data?.places.map((place) => (
              <Marker
                key={place.id}
                coordinate={{ latitude: place.latitude, longitude: place.longitude }}
                title={place.name}
                description={place.category}
              />
            ))}
          </MapView>
        </Card>

        <View className="mt-3 mb-2">
          {searchMutation.isPending ? (
            <View className="flex-row items-center gap-2">
              <ActivityIndicator color="#0ACF83" />
              <Text className="text-sm text-muted">Looking through nearby places...</Text>
            </View>
          ) : null}

          {searchMutation.error ? (
            <Text className="text-sm text-red-300">{searchMutation.error.message}</Text>
          ) : null}

          {searchMutation.data ? (
            <Text className="text-sm text-muted">
              {searchMutation.data.places.length} places found for {searchMutation.data.interpretedQuery}
            </Text>
          ) : location.error ? (
            <Text className="text-sm text-muted">{location.error} Include a city in prompt to search anyway.</Text>
          ) : null}
        </View>
      </View>
    </SafeAreaView>
  );
}
