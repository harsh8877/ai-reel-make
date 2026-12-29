export interface ColorToken {
  name: string;
  token: string;
  value: string;
  usage: string;
  textColor?: "light" | "dark";
}

export const COLOR_TOKENS: ColorToken[] = [
  {
    name: "Background",
    token: "--color-bg",
    value: "#0B0B0F",
    usage: "App canvas & viewport base",
  },
  {
    name: "Surface",
    token: "--color-surface",
    value: "#14141B",
    usage: "Cards, panels, drawers, timeline rails",
  },
  {
    name: "Raised",
    token: "--color-raised",
    value: "#1C1C26",
    usage: "Elevated cards, hover states, secondary buttons",
  },
  {
    name: "Border",
    token: "--color-border",
    value: "rgba(255,255,255,0.08)",
    usage: "Hairline dividers, card outlines, input rings",
  },
  {
    name: "Text",
    token: "--color-text",
    value: "#F4F4F6",
    usage: "Primary copy, headings, active controls",
    textColor: "dark",
  },
  {
    name: "Muted",
    token: "--color-muted",
    value: "#9A9AA8",
    usage: "Labels, metadata, captions, inactive tabs",
    textColor: "dark",
  },
  {
    name: "Accent Start",
    token: "--color-accent-start",
    value: "#FF7A45",
    usage: "Gradient origin, warmth highlight, active marks",
    textColor: "dark",
  },
  {
    name: "Accent End",
    token: "--color-accent-end",
    value: "#FF3D77",
    usage: "Gradient terminus, viral score badges, live dot",
  },
];

export const SEMANTIC_TOKENS: ColorToken[] = [
  {
    name: "Success",
    token: "--color-success",
    value: "#34D399",
    usage: "Export complete, upload verified",
    textColor: "dark",
  },
  {
    name: "Warning",
    token: "--color-warning",
    value: "#FBBF24",
    usage: "Low resolution warning, long clip notice",
    textColor: "dark",
  },
  {
    name: "Danger",
    token: "--color-danger",
    value: "#F87171",
    usage: "Destructive actions, failed renders",
    textColor: "dark",
  },
  {
    name: "Info",
    token: "--color-info",
    value: "#60A5FA",
    usage: "AI hints, tips, caption syncing",
    textColor: "dark",
  },
];

export const SPACING_SCALE = [
  { step: 1, px: 8, rem: "0.5rem", className: "p-2", label: "Tight icon/label gap" },
  { step: 2, px: 16, rem: "1rem", className: "p-4", label: "Compact control padding" },
  { step: 3, px: 24, rem: "1.5rem", className: "p-6", label: "Standard card padding" },
  { step: 4, px: 32, rem: "2rem", className: "p-8", label: "Panel / modal spacing" },
  { step: 6, px: 48, rem: "3rem", className: "p-12", label: "Section gutter" },
  { step: 8, px: 64, rem: "4rem", className: "p-16", label: "Hero vertical rhythm" },
] as const;

export const RADIUS_SCALE = [
  { name: "md", value: "12px", className: "rounded-[12px]", usage: "Buttons, inputs, tooltips, inner controls" },
  { name: "lg", value: "20px", className: "rounded-[20px]", usage: "Cards, modals, video preview frames" },
  { name: "full", value: "9999px", className: "rounded-full", usage: "Pills, avatars, slider thumbs, progress tracks" },
] as const;

export const TYPE_SCALE = [
  {
    role: "Display",
    font: "Space Grotesk",
    size: "48px / 1.08",
    weight: "700",
    tracking: "-0.03em",
    sample: "Turn long videos into viral 9:16 reels.",
    className: "font-heading text-4xl sm:text-5xl font-bold tracking-[-0.03em] leading-[1.08]",
  },
  {
    role: "Heading 1",
    font: "Space Grotesk",
    size: "32px / 1.15",
    weight: "600",
    tracking: "-0.025em",
    sample: "Auto-framed for every vertical feed",
    className: "font-heading text-[32px] font-semibold tracking-[-0.025em] leading-[1.15]",
  },
  {
    role: "Heading 2",
    font: "Space Grotesk",
    size: "24px / 1.25",
    weight: "600",
    tracking: "-0.02em",
    sample: "Design System Components",
    className: "font-heading text-2xl font-semibold tracking-[-0.02em] leading-[1.25]",
  },
  {
    role: "Heading 3",
    font: "Space Grotesk",
    size: "18px / 1.35",
    weight: "600",
    tracking: "-0.015em",
    sample: "Hook Score & Caption Timing",
    className: "font-heading text-lg font-semibold tracking-[-0.015em] leading-[1.35]",
  },
  {
    role: "Body",
    font: "Inter",
    size: "15px / 1.6",
    weight: "400",
    tracking: "0em",
    sample: "Upload podcasts, webinars, or vlogs. ReelCraft detects high-retention hooks, tracks speakers, and styles kinetic captions.",
    className: "font-sans text-[15px] leading-[1.6] text-rc-text",
  },
  {
    role: "Muted / Meta",
    font: "Inter",
    size: "13px / 1.5",
    weight: "500",
    tracking: "0.005em",
    sample: "1080 × 1920 · 60 FPS · H.264 · 00:42",
    className: "font-sans text-[13px] font-medium leading-[1.5] text-rc-muted",
  },
  {
    role: "Overline",
    font: "Inter",
    size: "11px / 1.4",
    weight: "600",
    tracking: "0.1em",
    sample: "AI HIGHLIGHT DETECTION",
    className: "font-sans text-[11px] font-semibold uppercase tracking-[0.1em] text-rc-muted",
  },
] as const;
