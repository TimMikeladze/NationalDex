"use client";

import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
} from "react";
import { boardBackground, usePanZoom } from "@/hooks/use-pan-zoom";
import {
  backgroundCss,
  COLUMN_WIDTH,
  type Collage,
  type CollageLayout,
} from "@/lib/collage";
import { cn } from "@/lib/utils";
import { cardImageUrl } from "@/types/tcg";

export interface CollageCanvasHandle {
  /** Zooms and centres so the whole frame is on screen. */
  fit: () => void;
  zoomBy: (factor: number) => void;
}

const MIN_SCALE = 0.05;
const MAX_SCALE = 4;

interface CollageCanvasProps {
  collage: Collage;
  layout: CollageLayout;
  selectedUid: string | null;
  onSelect: (uid: string | null) => void;
  onScaleChange?: (scale: number) => void;
  /** Room the floating controls take at the bottom, so "fit" clears them. */
  bottomInset?: number;
}

/**
 * An endless board the collage's frame sits on.
 *
 * Drag anywhere to pan, pinch or ctrl/⌘-scroll to zoom, and scroll with a
 * trackpad or wheel to move around. Tapping a card selects it. The board is
 * one transformed layer, so a wall of hundreds of cards pans as one piece.
 */
export const CollageCanvas = forwardRef<
  CollageCanvasHandle,
  CollageCanvasProps
>(function CollageCanvas(
  { collage, layout, selectedUid, onSelect, onScaleChange, bottomInset = 0 },
  ref,
) {
  // Until the board is moved by hand it keeps fitting itself — to a panel
  // opening beside it, a phone turning, the wall growing a column.
  const autoFit = useRef(true);

  const {
    viewportRef,
    view,
    setView,
    zoomAround,
    clampScale,
    handleKey,
    pointerHandlers,
  } = usePanZoom({
    initial: { x: 0, y: 0, scale: 0.5 },
    minScale: MIN_SCALE,
    maxScale: MAX_SCALE,
    onViewChange: (next) => onScaleChange?.(next.scale),
    onUserMove: () => {
      autoFit.current = false;
    },
    onTap: (target) => {
      const tile = target.closest<HTMLElement>("[data-tile-uid]");
      const uid = tile?.dataset.tileUid ?? null;
      onSelect(uid && uid !== selectedUid ? uid : null);
    },
  });

  const fit = useCallback(() => {
    const element = viewportRef.current;
    if (!element) return;
    const { width, height } = element.getBoundingClientRect();
    const margin = Math.min(48, width * 0.06);
    const availableHeight = Math.max(80, height - bottomInset - margin * 2);
    const scale = clampScale(
      Math.min(
        (width - margin * 2) / layout.width,
        availableHeight / layout.height,
      ),
    );
    setView({
      scale,
      x: (width - layout.width * scale) / 2,
      y: margin + (availableHeight - layout.height * scale) / 2,
    });
    autoFit.current = true;
  }, [
    layout.width,
    layout.height,
    bottomInset,
    setView,
    clampScale,
    viewportRef,
  ]);

  useImperativeHandle(
    ref,
    () => ({ fit, zoomBy: (factor) => zoomAround(factor) }),
    [fit, zoomAround],
  );

  // Fit on first show, and again whenever the frame changes shape — a new
  // frame preset or column count is a different picture, not a nudge.
  const shapeKey = `${collage.settings.frame}:${collage.settings.columns}`;
  const fittedFor = useRef<string | null>(null);
  useEffect(() => {
    if (fittedFor.current === shapeKey) return;
    fittedFor.current = shapeKey;
    fit();
  }, [shapeKey, fit]);

  // A fitted board stays fitted while its size is still settling.
  useEffect(() => {
    if (autoFit.current) fit();
  }, [fit]);

  useEffect(() => {
    const element = viewportRef.current;
    if (!element) return;
    const observer = new ResizeObserver(() => {
      if (autoFit.current) fit();
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [fit, viewportRef]);

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (handleKey(event)) return;
    if (event.key === "0") fit();
    else if (event.key === "Escape") onSelect(null);
  };

  const { settings } = collage;
  const fixedFrame = settings.frame !== "fit";

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: a pan-and-zoom surface; every action on it also has a button or a key.
    <div
      ref={viewportRef}
      // biome-ignore lint/a11y/noNoninteractiveTabindex: focusable so the arrow keys pan and +/- zoom.
      tabIndex={0}
      role="application"
      aria-roledescription="canvas"
      aria-label="Collage canvas. Drag to pan, pinch or use plus and minus to zoom."
      className="relative size-full touch-none select-none overflow-hidden bg-muted/40 outline-none [-webkit-touch-callout:none]"
      style={boardBackground(view)}
      {...pointerHandlers}
      onKeyDown={onKeyDown}
    >
      <div
        className="absolute left-0 top-0 origin-top-left will-change-transform"
        style={{
          transform: `translate3d(${view.x}px, ${view.y}px, 0) scale(${view.scale})`,
        }}
      >
        <div
          className={cn(
            "relative shadow-[0_8px_40px_rgba(0,0,0,0.25)]",
            fixedFrame && "overflow-hidden",
          )}
          style={{
            width: layout.width,
            height: layout.height,
            background: backgroundCss(settings.background),
          }}
        >
          {layout.tiles.map((tile) => {
            const src = cardImageUrl(tile.card.image, "low", "webp");
            const selected = tile.card.uid === selectedUid;
            const radius = layout.radius * (tile.width / COLUMN_WIDTH);
            return (
              <div
                key={tile.key}
                data-tile-uid={tile.card.uid}
                className={cn(
                  "absolute cursor-pointer transition-[left,top,width,height,transform] duration-300 ease-out motion-reduce:transition-none",
                  selected && "z-10",
                )}
                style={{
                  left: tile.x,
                  top: tile.y,
                  width: tile.width,
                  height: tile.height,
                  transform: `rotate(${tile.rotation}deg)`,
                }}
              >
                <div
                  className="size-full overflow-hidden bg-neutral-500/30"
                  style={{
                    borderRadius: radius,
                    boxShadow:
                      settings.shadow > 0
                        ? `0 ${tile.width * 0.04 * settings.shadow}px ${
                            tile.width * 0.12 * settings.shadow
                          }px rgba(0,0,0,${0.25 + settings.shadow * 0.35})`
                        : undefined,
                  }}
                >
                  {src ? (
                    // biome-ignore lint/performance/noImgElement: hundreds of absolutely placed scans on a transformed layer; the image optimiser adds nothing here.
                    <img
                      src={src}
                      alt={tile.card.name}
                      draggable={false}
                      loading="lazy"
                      decoding="async"
                      className="pointer-events-none size-full object-cover"
                    />
                  ) : (
                    <div className="flex size-full items-center justify-center p-4 text-center text-[20px] text-white/70">
                      {tile.card.name}
                    </div>
                  )}
                </div>
                {selected && (
                  <div
                    className="pointer-events-none absolute -inset-[6px] border-[4px] border-sky-400"
                    style={{ borderRadius: radius + 6 }}
                  />
                )}
              </div>
            );
          })}

          {layout.tiles.length === 0 && (
            <div className="absolute inset-0 flex items-center justify-center p-8 text-center text-[28px] text-white/60 mix-blend-difference">
              add cards to start
            </div>
          )}
        </div>
      </div>
    </div>
  );
});
