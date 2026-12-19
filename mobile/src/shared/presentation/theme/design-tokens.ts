export const colors = {
  // Brand & Primary
  primary: "#F2741F",
  primaryDark: "#D95F14",
  primaryText: "#C2510A",
  primarySoft: "#FFF1E3",
  primarySoftBorder: "#F7C59F",

  // Neutrals
  bg: "#F7F7F7",
  surface: "#FFFFFF",
  surfaceMuted: "#F2F2F2",
  border: "#E6E6E6",
  borderStrong: "#D8D8D8",
  divider: "#EEEEEE",

  // Text
  textPrimary: "#1F1F1F",
  textSecondary: "#6B6B6B",
  textMuted: "#8C8C8C",
  textOnPrimary: "#FFFFFF",

  // Semantic
  success: "#16803C",
  successBg: "#E8F6EE",
  danger: "#DC2626",
  dangerBg: "#FEECEC",
  dangerBorder: "#F5C2C2",
  warningBg: "#FFF5EB",
  warningText: "#9A4A10",
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

export const radius = {
  sm: 8,
  md: 10,
  lg: 12,
  xl: 16,
  xxl: 20,
  pill: 999,
} as const;

export const typography = {
  brand: { fontSize: 22, fontWeight: "800" as const, color: colors.primary },
  pageTitle: { fontSize: 22, lineHeight: 30, fontWeight: "700" as const, color: colors.textPrimary },
  sectionTitle: { fontSize: 17, lineHeight: 24, fontWeight: "700" as const, color: colors.textPrimary },
  cardTitle: { fontSize: 14, lineHeight: 20, fontWeight: "600" as const, color: colors.textPrimary },
  body: { fontSize: 14, lineHeight: 21, color: colors.textPrimary },
  muted: { fontSize: 13, lineHeight: 19, color: colors.textSecondary },
  caption: { fontSize: 12, lineHeight: 17, color: colors.textSecondary },
  price: { fontSize: 16, lineHeight: 22, fontWeight: "700" as const, color: colors.primary },
} as const;
