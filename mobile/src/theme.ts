/**
 * Unified dark Apple-native design tokens for SaathCall mobile.
 * Focus: true OLED obsidian canvas, translucent elevated glass surfaces,
 * hairline borders (never heavy gray boxes), generous spacing, calm typography.
 */
export const THEME = {
  bg: "#050609",
  surface: "#0d1017",
  surfaceElevated: "#141824",
  surfaceGlass: "rgba(255,255,255,0.045)",
  surfaceGlassStrong: "rgba(255,255,255,0.08)",
  hairline: "rgba(255,255,255,0.08)",
  hairlineStrong: "rgba(255,255,255,0.14)",

  textPrimary: "#f8fafc",
  textSecondary: "#94a3b8",
  textMuted: "#64748b",

  emerald: "#10b981",
  emeraldBright: "#34d399",
  emeraldSoft: "rgba(16,185,129,0.14)",
  emeraldBorder: "rgba(16,185,129,0.34)",

  sky: "#38bdf8",
  skySoft: "rgba(56,189,248,0.14)",
  skyBorder: "rgba(56,189,248,0.32)",

  amber: "#f59e0b",
  amberBright: "#fbbf24",
  amberSoft: "rgba(245,158,11,0.14)",
  amberBorder: "rgba(245,158,11,0.32)",

  violet: "#a78bfa",
  violetSolid: "#7c3aed",
  violetSoft: "rgba(139,92,246,0.15)",
  violetBorder: "rgba(139,92,246,0.32)",

  rose: "#fb7185",
  roseSoft: "rgba(244,63,94,0.14)",

  radiusSm: 12,
  radiusMd: 18,
  radiusLg: 24,
  radiusXl: 30,
  radiusPill: 999,
} as const;
