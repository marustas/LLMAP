import { useEffect } from "react";
import { View } from "react-native";
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming
} from "react-native-reanimated";
import { cn } from "@/lib/cn";

type MapMarkerDotProps = {
  selected: boolean;
};

export function MapMarkerDot({ selected }: MapMarkerDotProps) {
  const pulse = useSharedValue(1);

  useEffect(() => {
    if (!selected) {
      cancelAnimation(pulse);
      pulse.value = 1;
      return;
    }

    pulse.value = withRepeat(
      withSequence(
        withTiming(1.24, {
          duration: 700,
          easing: Easing.inOut(Easing.ease)
        }),
        withTiming(1, {
          duration: 700,
          easing: Easing.inOut(Easing.ease)
        })
      ),
      -1,
      false
    );

    return () => {
      cancelAnimation(pulse);
      pulse.value = 1;
    };
  }, [pulse, selected]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulse.value }]
  }));

  return (
    <Animated.View style={animatedStyle}>
      <View
        className={cn(
          "rounded-full border-2 border-white",
          selected ? "h-4 w-4 bg-[#FFD166] shadow-sm shadow-[#FFD166]" : "h-3.5 w-3.5 bg-accent"
        )}
      />
    </Animated.View>
  );
}
