import { Pressable, Text } from "react-native";
import type { ComponentProps } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/cn";

const buttonVariants = cva(
  "items-center justify-center rounded-xl px-4 py-3 active:opacity-80",
  {
    variants: {
      variant: {
        default: "bg-accent",
        secondary: "bg-surface border border-border",
        ghost: "bg-transparent"
      },
      size: {
        default: "h-11",
        sm: "h-9 px-3",
        lg: "h-12 px-6"
      }
    },
    defaultVariants: {
      variant: "default",
      size: "default"
    }
  }
);

const labelVariants = cva("font-semibold", {
  variants: {
    variant: {
      default: "text-[#042113]",
      secondary: "text-white",
      ghost: "text-muted"
    }
  },
  defaultVariants: {
    variant: "default"
  }
});

type ButtonProps = ComponentProps<typeof Pressable> &
  VariantProps<typeof buttonVariants> & {
    label: string;
  };

export function Button({ className, label, variant, size, ...props }: ButtonProps) {
  return (
    <Pressable className={cn(buttonVariants({ variant, size }), className)} {...props}>
      <Text className={cn(labelVariants({ variant }))}>{label}</Text>
    </Pressable>
  );
}
