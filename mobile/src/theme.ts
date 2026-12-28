import { Platform } from "react-native";

/**
 * SaathCall "Ink & Marigold" design tokens.
 * Warm near-black ink canvas, cream typography, a single marigold accent
 * (Indian, human, calm) with sage for "safe" and misty blue for secondary
 * Bailout / Telegram states. Deliberately avoids neon greens and purples.
 */
export const THEME = {
  bg: "#0B0A09",
  surface: "#151311",
  surfaceElevated: "#1E1B18",
  surfaceGlass: "rgba(244,238,227,0.04)",
  surfaceGlassStrong: "rgba(244,238,227,0.075)",
  hairline: "rgba(244,238,227,0.08)",
  hairlineStrong: "rgba(244,238,227,0.14)",

  textPrimary: "#F4EEE3",
  textSecondary: "#ABA396",
  textMuted: "#6F685E",

  // Primary accent — marigold
  accent: "#E9A23B",
  accentDeep: "#C7831F",
  accentInk: "#1A1206",
  accentSoft: "rgba(233,162,59,0.13)",
  accentBorder: "rgba(233,162,59,0.32)",

  // Safe / positive — sage
  sage: "#9DC0A3",
  sageDeep: "#5E8A68",
  sageSoft: "rgba(157,192,163,0.12)",
  sageBorder: "rgba(157,192,163,0.3)",

  // Secondary / Bailout / Telegram — mist blue
  mist: "#A9BED1",
  mistInk: "#0F1720",
  mistSoft: "rgba(169,190,209,0.12)",
  mistBorder: "rgba(169,190,209,0.3)",

  // Warm terracotta for "live" states
  clay: "#D9826A",
  claySoft: "rgba(217,130,106,0.13)",
  clayBorder: "rgba(217,130,106,0.32)",

  rose: "#E07A7A",
  roseSoft: "rgba(224,122,122,0.13)",

  switchOff: "#2A2622",

  radiusSm: 12,
  radiusMd: 18,
  radiusLg: 24,
  radiusXl: 32,
  radiusPill: 999,
} as const;

export const FONTS = {
  display: Platform.select({
    ios: "Georgia",
    android: "serif",
    default: undefined,
  }),
} as const;
