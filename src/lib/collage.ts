/**
 * Card collages: the model, the masonry layout and the export presets.
 *
 * Pure on purpose — the editor draws a layout with the DOM and the exporter
 * draws the same layout onto a canvas, so the one thing they must agree on
 * lives here and is tested on its own.
 */

/** Width of one masonry column, in canvas units. Exports scale from this. */
export const COLUMN_WIDTH = 240;

/** Every trading card is 63 × 88 mm. */
export const CARD_ASPECT = 88 / 63;

/** Most tiles a filled frame will lay out before it stops repeating cards. */
export const MAX_TILES = 600;

export type CollageSpan = 1 | 2 | 3;

export interface CollageCard {
  /** Unique within the collage — the same card can go in twice. */
  uid: string;
  /** TCGdex card id. */
  id: string;
  name: string;
  localId: string;
  /** Image base URL, without quality or extension. */
  image?: string;
  /** How many columns the card is wide. */
  span: CollageSpan;
}

export type CollageFrameId =
  | "fit"
  | "device"
  | "phone"
  | "tablet"
  | "desktop"
  | "square";

export interface CollageFrame {
  id: CollageFrameId;
  label: string;
  hint: string;
  /** Output size in pixels; null for "fit", whose size is the content's. */
  size: { width: number; height: number } | null;
}

export const COLLAGE_FRAMES: CollageFrame[] = [
  { id: "fit", label: "fit", hint: "as tall as the cards", size: null },
  {
    id: "device",
    label: "this device",
    hint: "wallpaper for this screen",
    // Resolved from the screen at the moment it is needed.
    size: { width: 1179, height: 2556 },
  },
  {
    id: "phone",
    label: "phone",
    hint: "1290 × 2796",
    size: { width: 1290, height: 2796 },
  },
  {
    id: "tablet",
    label: "tablet",
    hint: "2048 × 2732",
    size: { width: 2048, height: 2732 },
  },
  {
    id: "desktop",
    label: "desktop",
    hint: "3840 × 2160",
    size: { width: 3840, height: 2160 },
  },
  {
    id: "square",
    label: "square",
    hint: "2048 × 2048",
    size: { width: 2048, height: 2048 },
  },
];

export interface CollageBackground {
  /** One colour is a fill; two are a linear gradient. */
  colors: [string] | [string, string];
  /** Gradient direction in degrees, CSS convention (0 = to top). */
  angle: number;
}

export interface CollageSettings {
  columns: number;
  /** Space between cards, canvas units. */
  gap: number;
  /** Space between the cards and the frame's edge, canvas units. */
  padding: number;
  /** Corner radius as a share of a one-column card's width. */
  radius: number;
  /** Most a card is turned either way, in degrees. */
  tilt: number;
  /** How far alternate columns start lower, as a share of a card. */
  stagger: number;
  /** Drop shadow strength, 0–1. */
  shadow: number;
  background: CollageBackground;
  frame: CollageFrameId;
  /** In a fixed frame, repeat the cards until there are no holes. */
  fill: boolean;
}

export interface Collage {
  id: string;
  name: string;
  cards: CollageCard[];
  settings: CollageSettings;
  createdAt: number;
  updatedAt: number;
}

export const DEFAULT_COLLAGE_SETTINGS: CollageSettings = {
  columns: 4,
  gap: 16,
  padding: 32,
  radius: 0.05,
  tilt: 0,
  stagger: 0,
  shadow: 0.35,
  background: { colors: ["#111114"], angle: 160 },
  frame: "fit",
  fill: true,
};

export const COLLAGE_LIMITS = {
  columns: { min: 1, max: 12 },
  gap: { min: 0, max: 96 },
  padding: { min: 0, max: 160 },
  radius: { min: 0, max: 0.15 },
  tilt: { min: 0, max: 20 },
  stagger: { min: 0, max: 1 },
  shadow: { min: 0, max: 1 },
} as const;

export const BACKGROUND_PRESETS: { name: string; value: CollageBackground }[] =
  [
    { name: "ink", value: { colors: ["#111114"], angle: 160 } },
    { name: "paper", value: { colors: ["#f4f1ea"], angle: 160 } },
    { name: "white", value: { colors: ["#ffffff"], angle: 160 } },
    { name: "dusk", value: { colors: ["#1e1b4b", "#831843"], angle: 160 } },
    { name: "ocean", value: { colors: ["#0c4a6e", "#134e4a"], angle: 180 } },
    { name: "ember", value: { colors: ["#7c2d12", "#facc15"], angle: 200 } },
    { name: "forest", value: { colors: ["#052e16", "#3f6212"], angle: 170 } },
    { name: "candy", value: { colors: ["#fbcfe8", "#bae6fd"], angle: 135 } },
    { name: "holo", value: { colors: ["#a5f3fc", "#e9d5ff"], angle: 120 } },
  ];

// =============================================================================
// Layout
// =============================================================================

export interface CollageTile {
  /** Key for the tile — a repeated card gets its own. */
  key: string;
  card: CollageCard;
  x: number;
  y: number;
  width: number;
  height: number;
  /** Degrees. */
  rotation: number;
}

export interface CollageLayout {
  width: number;
  height: number;
  tiles: CollageTile[];
  /** Corner radius in canvas units, already resolved from the setting. */
  radius: number;
}

/** A stable number in [0, 1) for a string, so a card's tilt never jumps. */
export function hashUnit(value: string): number {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index++) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) / 4294967296;
}

export function clampSetting<K extends keyof typeof COLLAGE_LIMITS>(
  key: K,
  value: number,
): number {
  const { min, max } = COLLAGE_LIMITS[key];
  if (!Number.isFinite(value)) return DEFAULT_COLLAGE_SETTINGS[key];
  return Math.min(max, Math.max(min, value));
}

export function frameById(id: CollageFrameId): CollageFrame {
  return COLLAGE_FRAMES.find((frame) => frame.id === id) ?? COLLAGE_FRAMES[0];
}

/**
 * The frame's output size in pixels. "This device" is the screen in its
 * current orientation at its full pixel density; the rest are fixed.
 */
export function frameSize(
  id: CollageFrameId,
  screen?: { width: number; height: number; dpr: number },
): { width: number; height: number } | null {
  const frame = frameById(id);
  if (!frame.size) return null;
  if (id === "device" && screen && screen.width > 0 && screen.height > 0) {
    return {
      width: Math.round(screen.width * screen.dpr),
      height: Math.round(screen.height * screen.dpr),
    };
  }
  return frame.size;
}

/** The frame's height over its width, or null when the content decides. */
export function frameAspect(
  id: CollageFrameId,
  screen?: { width: number; height: number; dpr: number },
): number | null {
  const size = frameSize(id, screen);
  return size ? size.height / size.width : null;
}

/**
 * Lays the cards out as a masonry wall.
 *
 * Every card has the same shape, so what makes it masonry rather than a grid
 * is width: a card can span one, two or three columns, and each goes into the
 * run of columns whose lowest card ends highest, leftmost first. Alternate
 * columns can start lower (`stagger`) so rows stop lining up.
 *
 * With a fixed frame (`aspect`) and `fill`, the cards repeat until every
 * column reaches the bottom edge, and staggered columns start above the top
 * edge instead of below it — a wallpaper has no holes at either end.
 */
export function layoutCollage(
  cards: CollageCard[],
  settings: CollageSettings,
  aspect: number | null,
): CollageLayout {
  const columns = Math.max(1, Math.round(settings.columns));
  const { gap, padding } = settings;
  const width =
    padding * 2 + columns * COLUMN_WIDTH + Math.max(0, columns - 1) * gap;
  const frameHeight = aspect === null ? null : width * aspect;
  const filling = frameHeight !== null && settings.fill && cards.length > 0;

  const oneCardHeight = COLUMN_WIDTH * CARD_ASPECT;
  const offset = settings.stagger * (oneCardHeight + gap) * 0.5;
  const heights = Array.from({ length: columns }, (_, column) => {
    const shift = column % 2 === 1 ? offset : 0;
    return filling ? padding - shift : padding + shift;
  });

  const tiles: CollageTile[] = [];
  const place = (card: CollageCard, key: string) => {
    const span = Math.min(card.span, columns);
    let bestColumn = 0;
    let bestTop = Number.POSITIVE_INFINITY;
    for (let column = 0; column + span <= columns; column++) {
      let top = Number.NEGATIVE_INFINITY;
      for (let step = 0; step < span; step++) {
        top = Math.max(top, heights[column + step]);
      }
      if (top < bestTop - 0.001) {
        bestTop = top;
        bestColumn = column;
      }
    }

    const tileWidth = span * COLUMN_WIDTH + (span - 1) * gap;
    const tileHeight = tileWidth * CARD_ASPECT;
    for (let step = 0; step < span; step++) {
      heights[bestColumn + step] = bestTop + tileHeight + gap;
    }

    const turn = settings.tilt * (hashUnit(key) * 2 - 1);
    tiles.push({
      key,
      card,
      x: padding + bestColumn * (COLUMN_WIDTH + gap),
      y: bestTop,
      width: tileWidth,
      height: tileHeight,
      rotation: Math.round(turn * 100) / 100,
    });
  };

  for (const card of cards) place(card, card.uid);

  if (filling && frameHeight !== null) {
    const bottom = frameHeight - padding;
    let round = 1;
    while (
      Math.min(...heights) < bottom &&
      tiles.length < MAX_TILES &&
      round < MAX_TILES
    ) {
      for (const card of cards) {
        if (Math.min(...heights) >= bottom || tiles.length >= MAX_TILES) break;
        place(card, `${card.uid}~${round}`);
      }
      round++;
    }
  }

  const contentHeight =
    tiles.length === 0
      ? padding * 2 + oneCardHeight
      : Math.max(...heights) - gap + padding;

  return {
    width,
    height: frameHeight ?? Math.max(contentHeight, padding * 2),
    tiles,
    radius: settings.radius * COLUMN_WIDTH,
  };
}

/** CSS for a background, for the editor. The exporter paints the same thing. */
export function backgroundCss(background: CollageBackground): string {
  const [from, to] = background.colors;
  if (!to) return from;
  return `linear-gradient(${background.angle}deg, ${from}, ${to})`;
}

/**
 * The start and end of a CSS linear gradient's line across a box, so a canvas
 * gradient covers the box exactly as the CSS one does.
 */
export function gradientLine(width: number, height: number, angle: number) {
  const radians = (angle * Math.PI) / 180;
  const dx = Math.sin(radians);
  const dy = -Math.cos(radians);
  const half = (Math.abs(width * dx) + Math.abs(height * dy)) / 2;
  const cx = width / 2;
  const cy = height / 2;
  return {
    x0: cx - dx * half,
    y0: cy - dy * half,
    x1: cx + dx * half,
    y1: cy + dy * half,
  };
}

/** Whether light text reads on this background. */
export function isDarkBackground(background: CollageBackground): boolean {
  const luminance = (hex: string) => {
    const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
    if (!match) return 0;
    const value = Number.parseInt(match[1], 16);
    const r = (value >> 16) & 255;
    const g = (value >> 8) & 255;
    const b = value & 255;
    return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  };
  const values = background.colors.map(luminance);
  return values.reduce((sum, value) => sum + value, 0) / values.length < 0.5;
}

export function newCardUid(): string {
  return `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

/** Re-checks a stored collage — old saves can predate fields read here. */
export function reviveCollage(value: unknown): Collage | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Partial<Collage>;
  if (typeof raw.id !== "string") return null;

  const stored = (raw.settings ?? {}) as Partial<CollageSettings>;
  const settings: CollageSettings = {
    ...DEFAULT_COLLAGE_SETTINGS,
    ...stored,
    background:
      stored.background && Array.isArray(stored.background.colors)
        ? stored.background
        : DEFAULT_COLLAGE_SETTINGS.background,
    frame: COLLAGE_FRAMES.some((frame) => frame.id === stored.frame)
      ? (stored.frame as CollageFrameId)
      : DEFAULT_COLLAGE_SETTINGS.frame,
  };
  for (const key of Object.keys(
    COLLAGE_LIMITS,
  ) as (keyof typeof COLLAGE_LIMITS)[]) {
    settings[key] = clampSetting(key, Number(settings[key]));
  }

  const cards = Array.isArray(raw.cards)
    ? raw.cards
        .filter(
          (card): card is CollageCard =>
            Boolean(card) &&
            typeof card.id === "string" &&
            typeof card.uid === "string",
        )
        .map((card) => ({
          ...card,
          name: card.name ?? card.id,
          localId: card.localId ?? "",
          span: ([1, 2, 3] as const).includes(card.span) ? card.span : 1,
        }))
    : [];

  return {
    id: raw.id,
    name: raw.name || "Untitled collage",
    cards,
    settings,
    createdAt: raw.createdAt ?? Date.now(),
    updatedAt: raw.updatedAt ?? Date.now(),
  };
}
