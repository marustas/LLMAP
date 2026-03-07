import type { Config } from "tailwindcss";

const config = {
  content: ["./app/**/*.{js,jsx,ts,tsx}", "./src/**/*.{js,jsx,ts,tsx}"],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        background: "#050D14",
        surface: "#0F1B2A",
        accent: "#0ACF83",
        muted: "#8190A5",
        border: "#1F2E42"
      },
      borderRadius: {
        xl: "1rem",
        "2xl": "1.25rem"
      }
    }
  },
  presets: [require("nativewind/preset")]
} satisfies Config;

export default config;
