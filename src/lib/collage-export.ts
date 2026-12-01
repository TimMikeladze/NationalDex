/**
 * Paints a collage layout onto a canvas and hands back a PNG.
 *
 * Browser-only. The editor draws with the DOM; this draws the same
 * `layoutCollage` result, so what is exported is what was on screen.
 */

import {
  type Collage,
  type CollageLayout,
  type CollageTile,
  gradientLine,
  isDarkBackground,
} from "@/lib/collage";
import { cardImageUrl } from "@/types/tcg";

/**
 * iOS refuses to allocate a canvas over 16,777,216 pixels and fails silently,
 * so every export is scaled to fit under it.
 */
export const MAX_CANVAS_PIXELS = 16_000_000;
export const MAX_CANVAS_SIDE = 8192;

/** The largest scale that keeps a layout within what every browser can draw. */
export function maxExportScale(layout: { width: number; height: number }) {
  const byArea = Math.sqrt(MAX_CANVAS_PIXELS / (layout.width * layout.height));
  const bySide = MAX_CANVAS_SIDE / Math.max(layout.width, layout.height);
  return Math.max(0.1, Math.min(byArea, bySide));
}

const imageCache = new Map<string, Promise<HTMLImageElement | null>>();

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.decoding = "async";
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = src;
  });
}

/**
 * A card scan the canvas is allowed to read back.
 *
 * Straight from TCGdex first, asking for CORS; if that is refused, through
 * the app's own image endpoint, which is same-origin and so never taints the
 * canvas. A card with no scan at all comes back null and is drawn as a plate.
 */
function loadCardImage(image: string | undefined) {
  const direct = cardImageUrl(image, "high", "webp");
  if (!direct) return Promise.resolve(null);
  let pending = imageCache.get(direct);
  if (!pending) {
    pending = loadImage(direct).then(
      (loaded) =>
        loaded ??
        loadImage(`/_next/image?url=${encodeURIComponent(direct)}&w=828&q=90`),
    );
    imageCache.set(direct, pending);
  }
  return pending;
}

function roundedRect(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
) {
  const r = Math.max(0, Math.min(radius, width / 2, height / 2));
  context.beginPath();
  context.moveTo(x + r, y);
  context.arcTo(x + width, y, x + width, y + height, r);
  context.arcTo(x + width, y + height, x, y + height, r);
  context.arcTo(x, y + height, x, y, r);
  context.arcTo(x, y, x + width, y, r);
  context.closePath();
}

function paintTile(
  context: CanvasRenderingContext2D,
  tile: CollageTile,
  image: HTMLImageElement | null,
  layout: CollageLayout,
  shadow: number,
  dark: boolean,
) {
  const radius = layout.radius * (tile.width / 240);
  context.save();
  context.translate(tile.x + tile.width / 2, tile.y + tile.height / 2);
  context.rotate((tile.rotation * Math.PI) / 180);
  const x = -tile.width / 2;
  const y = -tile.height / 2;

  // The shadow is cast by a solid card first: a clipped image casts none.
  if (shadow > 0) {
    context.save();
    context.shadowColor = `rgba(0, 0, 0, ${0.25 + shadow * 0.35})`;
    context.shadowBlur = tile.width * 0.12 * shadow;
    context.shadowOffsetY = tile.width * 0.04 * shadow;
    roundedRect(context, x, y, tile.width, tile.height, radius);
    context.fillStyle = "#000";
    context.fill();
    context.restore();
  }

  roundedRect(context, x, y, tile.width, tile.height, radius);
  context.clip();
  if (image) {
    context.drawImage(image, x, y, tile.width, tile.height);
  } else {
    context.fillStyle = dark ? "#26262b" : "#e7e5e4";
    context.fillRect(x, y, tile.width, tile.height);
    context.fillStyle = dark ? "#a1a1aa" : "#57534e";
    context.font = `${Math.round(tile.width * 0.07)}px ui-monospace, monospace`;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(tile.card.name, 0, 0, tile.width * 0.85);
  }
  context.restore();
}

export interface RenderOptions {
  /** Output pixels per canvas unit. */
  scale: number;
  onProgress?: (done: number, total: number) => void;
}

export async function renderCollage(
  collage: Collage,
  layout: CollageLayout,
  { scale, onProgress }: RenderOptions,
): Promise<Blob> {
  const safeScale = Math.min(scale, maxExportScale(layout));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(layout.width * safeScale);
  canvas.height = Math.round(layout.height * safeScale);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("This browser cannot draw the image.");

  const { background, shadow } = collage.settings;
  context.scale(safeScale, safeScale);

  const [from, to] = background.colors;
  if (to) {
    const line = gradientLine(layout.width, layout.height, background.angle);
    const gradient = context.createLinearGradient(
      line.x0,
      line.y0,
      line.x1,
      line.y1,
    );
    gradient.addColorStop(0, from);
    gradient.addColorStop(1, to);
    context.fillStyle = gradient;
  } else {
    context.fillStyle = from;
  }
  context.fillRect(0, 0, layout.width, layout.height);

  // Every distinct scan once, however often a filled frame repeats it.
  const unique = [
    ...new Set(layout.tiles.map((tile) => tile.card.image ?? "")),
  ];
  let done = 0;
  const images = new Map<string, HTMLImageElement | null>();
  await Promise.all(
    unique.map(async (image) => {
      images.set(image, image ? await loadCardImage(image) : null);
      done++;
      onProgress?.(done, unique.length);
    }),
  );

  const dark = isDarkBackground(background);
  for (const tile of layout.tiles) {
    // Off the frame entirely — a staggered fill starts above the top edge.
    if (tile.y > layout.height || tile.y + tile.height < 0) continue;
    paintTile(
      context,
      tile,
      images.get(tile.card.image ?? "") ?? null,
      layout,
      shadow,
      dark,
    );
  }

  return new Promise((resolve, reject) => {
    try {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error("The image was too large to make."));
      }, "image/png");
    } catch (error) {
      reject(error);
    }
  });
}

/** A file name a person would recognise in their downloads. */
export function exportFileName(collage: Collage, suffix: string) {
  const slug =
    collage.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "collage";
  return `${slug}-${suffix}.png`;
}
