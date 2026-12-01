"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export interface PanZoomView {
  /** Screen position of the board's origin, in CSS pixels. */
  x: number;
  y: number;
  scale: number;
}

/** Movement under this many pixels is a tap, not a pan. */
const TAP_SLOP = 6;
const KEY_STEP = 60;

interface UsePanZoomOptions {
  initial: PanZoomView;
  minScale: number;
  maxScale: number;
  /** A press that did not move: the element it landed on, or null. */
  onTap?: (target: HTMLElement) => void;
  /** Any change made by hand — drag, pinch, wheel, keys — not by `setView`. */
  onUserMove?: () => void;
  /** Every change, for readouts like a zoom percentage. */
  onViewChange?: (view: PanZoomView) => void;
}

/**
 * An endless board you move around with your hands.
 *
 * Drag to pan, pinch to zoom around your fingers, scroll with a trackpad or
 * wheel to move and ctrl/⌘-scroll (a trackpad pinch) to zoom; arrow keys pan
 * and +/- zoom. A press that does not move is a tap. The board is one
 * transformed layer, so the caller only has to place things in board units.
 */
export function usePanZoom({
  initial,
  minScale,
  maxScale,
  onTap,
  onUserMove,
  onViewChange,
}: UsePanZoomOptions) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const [view, setViewState] = useState(initial);
  // The latest view, for handlers that run between renders (a pinch moves
  // many times a frame).
  const viewRef = useRef(view);

  const clampScale = useCallback(
    (scale: number) => Math.min(maxScale, Math.max(minScale, scale)),
    [minScale, maxScale],
  );

  const commit = useCallback(
    (next: PanZoomView, byHand: boolean) => {
      viewRef.current = next;
      setViewState(next);
      onViewChange?.(next);
      if (byHand) onUserMove?.();
    },
    [onViewChange, onUserMove],
  );

  /** Moves the board from code; not reported as a move by hand. */
  const setView = useCallback(
    (next: PanZoomView) => commit(next, false),
    [commit],
  );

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
      commit(
        {
          scale,
          x: px - (px - current.x) * ratio,
          y: py - (py - current.y) * ratio,
        },
        true,
      );
    },
    [clampScale, commit],
  );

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
      commit(
        {
          ...current,
          x: current.x - event.deltaX * unit,
          y: current.y - event.deltaY * unit,
        },
        true,
      );
    };
    element.addEventListener("wheel", onWheel, { passive: false });
    return () => element.removeEventListener("wheel", onWheel);
  }, [zoomAround, commit]);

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

  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{
    startX: number;
    startY: number;
    moved: boolean;
    pinchDistance: number | null;
    target: HTMLElement;
  } | null>(null);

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
    if (pointers.current.size === 1) {
      gesture.current = {
        startX: event.clientX,
        startY: event.clientY,
        moved: false,
        pinchDistance: null,
        target: event.target as HTMLElement,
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
      commit(
        {
          scale,
          x: px - (px - current.x) * ratio + (mid.x - oldMid.x),
          y: py - (py - current.y) * ratio + (mid.y - oldMid.y),
        },
        true,
      );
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
    commit(
      {
        ...current,
        x: current.x + (next.x - previous.x),
        y: current.y + (next.y - previous.y),
      },
      true,
    );
  };

  const onPointerEnd = (event: React.PointerEvent<HTMLDivElement>) => {
    pointers.current.delete(event.pointerId);
    const state = gesture.current;
    if (pointers.current.size === 0) {
      if (state && !state.moved && event.type === "pointerup") {
        onTap?.(state.target);
      }
      gesture.current = null;
    } else if (state) {
      // One finger lifted out of a pinch: carry on panning with the other.
      state.pinchDistance = null;
    }
  };

  /** Arrow keys pan, +/- zoom. Returns whether the key was used. */
  const handleKey = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const current = viewRef.current;
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [KEY_STEP, 0],
      ArrowRight: [-KEY_STEP, 0],
      ArrowUp: [0, KEY_STEP],
      ArrowDown: [0, -KEY_STEP],
    };
    const delta = moves[event.key];
    if (delta) {
      event.preventDefault();
      commit(
        { ...current, x: current.x + delta[0], y: current.y + delta[1] },
        true,
      );
      return true;
    }
    if (event.key === "+" || event.key === "=") {
      zoomAround(1.2);
      return true;
    }
    if (event.key === "-") {
      zoomAround(1 / 1.2);
      return true;
    }
    return false;
  };

  return {
    viewportRef,
    view,
    viewRef,
    setView,
    zoomAround,
    clampScale,
    handleKey,
    pointerHandlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp: onPointerEnd,
      onPointerCancel: onPointerEnd,
    },
  };
}

/** The dotted floor under a board, moving and scaling with it. */
export function boardBackground(view: PanZoomView, gap = 24) {
  const size = gap * view.scale < 8 ? gap * 4 : gap;
  return {
    backgroundImage:
      "radial-gradient(circle, color-mix(in srgb, var(--foreground) 18%, transparent) 1px, transparent 1.2px)",
    backgroundSize: `${size * view.scale}px ${size * view.scale}px`,
    backgroundPosition: `${view.x}px ${view.y}px`,
  };
}
