import { Text, View } from "react-native";
import type { Place } from "@llmap/shared";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

function formatDistance(distanceMeters: number | undefined): string {
  if (!distanceMeters || Number.isNaN(distanceMeters)) return "Distance unknown";
  if (distanceMeters < 1000) return `${Math.round(distanceMeters)} m away`;
  return `${(distanceMeters / 1000).toFixed(1)} km away`;
}

type PlaceDetailsCardProps = {
  place: Place;
  onPressDirections: () => void;
  onPressWebsite: () => void;
  onToggleFavorite: () => void;
  isFavorite: boolean;
  websiteDisabled?: boolean;
};

export function PlaceDetailsCard({
  place,
  onPressDirections,
  onPressWebsite,
  onToggleFavorite,
  isFavorite,
  websiteDisabled
}: PlaceDetailsCardProps) {
  return (
    <Card className="mt-3 p-3">
      <View className="flex-row items-start justify-between gap-2">
        <View className="flex-1">
          <Text className="text-base font-semibold text-white" numberOfLines={1}>
            {place.name}
          </Text>
          <Text className="mt-1 text-xs text-muted" numberOfLines={1}>
            {place.category} • {formatDistance(place.distanceMeters)}
          </Text>
        </View>

        <View className="rounded-full border border-border px-2 py-1">
          <Text className="text-[10px] font-medium uppercase tracking-wide text-muted">{place.source}</Text>
        </View>
      </View>

      <Text className="mt-2 text-xs text-muted" numberOfLines={2}>
        {place.address ?? "No address available"}
      </Text>

      <View className="mt-3 flex-row gap-2">
        <Button
          className="flex-1"
          variant={isFavorite ? "default" : "secondary"}
          label={isFavorite ? "Saved" : "Save"}
          onPress={onToggleFavorite}
        />
        <Button className="flex-1" variant="secondary" label="Directions" onPress={onPressDirections} />
        <Button
          className="flex-1"
          label={websiteDisabled ? "No Website" : "Website"}
          onPress={onPressWebsite}
          disabled={websiteDisabled}
          variant={websiteDisabled ? "secondary" : "default"}
        />
      </View>
    </Card>
  );
}
