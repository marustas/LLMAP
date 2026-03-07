import { TextInput, View } from "react-native";
import { useState, type ComponentProps } from "react";
import { cn } from "@/lib/cn";

type InputProps = ComponentProps<typeof TextInput>;

export function Input({ className, ...props }: InputProps) {
  const [isFocused, setIsFocused] = useState(false);
  const { onFocus, onBlur, ...restProps } = props;

  return (
    <View
      className={cn(
        "rounded-xl border border-border bg-surface px-3 py-1 transition-colors duration-150",
        isFocused ? "border-accent bg-[#11253a]" : "hover:border-accent/60 hover:bg-[#0f2235]"
      )}
    >
      <TextInput
        className={cn("h-10 text-base text-white outline-none", className)}
        placeholderTextColor="#6D7C92"
        {...restProps}
        onFocus={(event) => {
          setIsFocused(true);
          onFocus?.(event);
        }}
        onBlur={(event) => {
          setIsFocused(false);
          onBlur?.(event);
        }}
      />
    </View>
  );
}
