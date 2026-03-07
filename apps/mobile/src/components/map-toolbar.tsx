import { Pressable, Text, View } from "react-native";

type MapToolbarProps = {
  styleLabel: string;
  onCycleStyle: () => void;
  onRecenter: () => void;
};

export function MapToolbar({ styleLabel, onCycleStyle, onRecenter }: MapToolbarProps) {
  return (
    <View className="absolute right-2 top-2 gap-2">
      <Pressable
        onPress={onCycleStyle}
        className="rounded-xl border border-border bg-background/80 px-3 py-2 active:opacity-80"
      >
        <Text className="text-[10px] font-semibold uppercase tracking-wide text-muted">{styleLabel}</Text>
      </Pressable>

      <Pressable
        onPress={onRecenter}
        className="rounded-xl border border-border bg-background/80 px-3 py-2 active:opacity-80"
      >
        <Text className="text-[10px] font-semibold uppercase tracking-wide text-muted">Recenter</Text>
      </Pressable>
    </View>
  );
}
