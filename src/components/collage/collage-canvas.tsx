"use client";

import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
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

interface View {
  x: number;
  y: number;
  scale: number;
}

const MIN_SCALE = 0.05;
const MAX_SCALE = 4;
/** Movement under this many pixels is a tap, not a pan. */
const TAP_SLOP = 6;

const clampScale = (scale: number) =>
  Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale));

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
  const viewportRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<View>({ x: 0, y: 0, scale: 0.5 });
  // The latest view, for handlers that run between renders (a pinch moves
  // many times a frame).
  const viewRef = useRef(view);

  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{
    startX: number;
    startY: number;
    moved: boolean;
    pinchDistance: number | null;
    tileUid: string | null;
  } | null>(null);

  // Until the board is moved by hand it keeps fitting itself — to a panel
  // opening beside it, a phone turning, the wall growing a column.
  const autoFit = useRef(true);

  const applyView = useCallback(
    (next: View, manual = true) => {
      if (manual) autoFit.current = false;
      viewRef.current = next;
      setView(next);
      onScaleChange?.(next.scale);
    },
    [onScaleChange],
  );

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
    applyView(
      {
        scale,
        x: (width - layout.width * scale) / 2,
        y: margin + (availableHeight - layout.height * scale) / 2,
      },
      false,
    );
    autoFit.current = true;
  }, [layout.width, layout.height, bottomInset, applyView]);

  const zoomAround = useCallback(
    (factor: number, clientX?: number, clientY?: number) => {
      const element = viewportRef.current;
      if (!element) return;
      const rect = element.getBoundingClientRect();
      const px = (clientX ?? rect.left + rect.width / 2) - rect.left;
      const py = (clientY ?? rect.top + rect.height / 2) - rect.top;
      const current = viewRef.current;
      const scale = clampScale(current.scale * factor);
      const ratio = scale / current.scale;
      applyView({
        scale,
        x: px - (px - current.x) * ratio,
        y: py - (py - current.y) * ratio,
      });
    },
    [applyView],
  );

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
  }, [fit]);

  // Wheel: a pinch on a trackpad arrives as ctrl+wheel; anything else scrolls
  // the board. Registered by hand because React's wheel listener is passive
  // and cannot stop the page from zooming.
  useEffect(() => {
    const element = viewportRef.current;
    if (!element) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      if (event.ctrlKey || event.metaKey) {
        zoomAround(
          Math.exp(-event.deltaY * 0.01),
          event.clientX,
          event.clientY,
        );
        return;
      }
      const unit = event.deltaMode === 1 ? 16 : 1;
      const current = viewRef.current;
      applyView({
        ...current,
        x: current.x - event.deltaX * unit,
        y: current.y - event.deltaY * unit,
      });
    };
    element.addEventListener("wheel", onWheel, { passive: false });
    return () => element.removeEventListener("wheel", onWheel);
  }, [zoomAround, applyView]);

  // iOS Safari's own pinch gesture events, which would otherwise zoom the page.
  useEffect(() => {
    const element = viewportRef.current;
    if (!element) return;
    const prevent = (event: Event) => event.preventDefault();
    element.addEventListener("gesturestart", prevent);
    element.addEventListener("gesturechange", prevent);
    return () => {
      element.removeEventListener("gesturestart", prevent);
      element.removeEventListener("gesturechange", prevent);
    };
  }, []);

  const pinchDistance = () => {
    const [a, b] = [...pointers.current.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    pointers.current.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
    });
    const tile = (event.target as HTMLElement).closest<HTMLElement>(
      "[data-tile-uid]",
    );
    if (pointers.current.size === 1) {
      gesture.current = {
        startX: event.clientX,
        startY: event.clientY,
        moved: false,
        pinchDistance: null,
        tileUid: tile?.dataset.tileUid ?? null,
      };
    } else if (pointers.current.size === 2 && gesture.current) {
      gesture.current.moved = true;
      gesture.current.pinchDistance = pinchDistance();
    }
  };

  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const previous = pointers.current.get(event.pointerId);
    const state = gesture.current;
    if (!previous || !state) return;
    const next = { x: event.clientX, y: event.clientY };

    if (pointers.current.size >= 2 && state.pinchDistance !== null) {
      const [a, b] = [...pointers.current.values()];
      const oldMid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      pointers.current.set(event.pointerId, next);
      const [c, d] = [...pointers.current.values()];
      const mid = { x: (c.x + d.x) / 2, y: (c.y + d.y) / 2 };
      const distance = pinchDistance();
      const factor = distance / Math.max(1, state.pinchDistance);
      state.pinchDistance = distance;

      const element = viewportRef.current;
      if (!element) return;
      const rect = element.getBoundingClientRect();
      const current = viewRef.current;
      const scale = clampScale(current.scale * factor);
      const ratio = scale / current.scale;
      const px = mid.x - rect.left;
      const py = mid.y - rect.top;
      applyView({
        scale,
        x: px - (px - current.x) * ratio + (mid.x - oldMid.x),
        y: py - (py - current.y) * ratio + (mid.y - oldMid.y),
      });
      return;
    }

    pointers.current.set(event.pointerId, next);
    if (
      !state.moved &&
      Math.hypot(next.x - state.startX, next.y - state.startY) < TAP_SLOP
    ) {
      return;
    }
    state.moved = true;
    const current = viewRef.current;
    applyView({
      ...current,
      x: current.x + (next.x - previous.x),
      y: current.y + (next.y - previous.y),
    });
  };

  const onPointerEnd = (event: React.PointerEvent<HTMLDivElement>) => {
    pointers.current.delete(event.pointerId);
    const state = gesture.current;
    if (pointers.current.size === 0) {
      if (state && !state.moved && event.type === "pointerup") {
        onSelect(
          state.tileUid && state.tileUid !== selectedUid ? state.tileUid : null,
        );
      }
      gesture.current = null;
    } else if (state) {
      // One finger lifted out of a pinch: carry on panning with the other.
      state.pinchDistance = null;
    }
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const step = 60;
    const current = viewRef.current;
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [step, 0],
      ArrowRight: [-step, 0],
      ArrowUp: [0, step],
      ArrowDown: [0, -step],
    };
    const delta = moves[event.key];
    if (delta) {
      event.preventDefault();
      applyView({
        ...current,
        x: current.x + delta[0],
        y: current.y + delta[1],
      });
    } else if (event.key === "+" || event.key === "=") {
      zoomAround(1.2);
    } else if (event.key === "-") {
      zoomAround(1 / 1.2);
    } else if (event.key === "0") {
      fit();
    } else if (event.key === "Escape") {
      onSelect(null);
    }
  };

  const { settings } = collage;
  const fixedFrame = settings.frame !== "fit";
  const dotGap = 24 * view.scale < 8 ? 24 * 4 : 24;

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
      style={{
        backgroundImage:
          "radial-gradient(circle, color-mix(in srgb, var(--foreground) 18%, transparent) 1px, transparent 1.2px)",
        backgroundSize: `${dotGap * view.scale}px ${dotGap * view.scale}px`,
        backgroundPosition: `${view.x}px ${view.y}px`,
      }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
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
