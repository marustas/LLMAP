import { View } from "react-native";
import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

type CardProps = ComponentProps<typeof View>;

export function Card({ className, ...props }: CardProps) {
  return (
    <View
      className={cn("rounded-2xl border border-border bg-surface/90 transition-colors duration-150", className)}
      {...props}
    />
  );
}
