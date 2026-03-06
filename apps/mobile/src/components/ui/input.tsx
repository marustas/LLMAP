import { TextInput, View } from "react-native";
import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

type InputProps = ComponentProps<typeof TextInput>;

export function Input({ className, ...props }: InputProps) {
  return (
    <View className="rounded-xl border border-border bg-surface px-3 py-1">
      <TextInput
        className={cn("h-10 text-base text-white", className)}
        placeholderTextColor="#6D7C92"
        {...props}
      />
    </View>
  );
}
