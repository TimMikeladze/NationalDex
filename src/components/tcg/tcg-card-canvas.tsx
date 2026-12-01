"use client";

import { Crosshair, Minus, Plus } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { useCardFavorites } from "@/hooks/use-card-favorites";
import { boardBackground, usePanZoom } from "@/hooks/use-pan-zoom";
import { CARD_ASPECT, hashUnit } from "@/lib/collage";
import { cn } from "@/lib/utils";
import type { TcgCardBrief, TcgLanguage } from "@/types/tcg";
import { cardImageUrl } from "@/types/tcg";
import { TcgCardLightbox } from "./tcg-card-lightbox";

/** Board units. A card is drawn at this width at 100% zoom. */
const CARD_W = 240;
const CARD_H = CARD_W * CARD_ASPECT;
const GAP = 28;
const PITCH_X = CARD_W + GAP;
const PITCH_Y = CARD_H + GAP;

/**
 * Zoomed out further than this, a desktop screen would hold several hundred
 * scans at once — more than is worth loading for cards too small to read.
 */
const MIN_SCALE = 0.2;
const MAX_SCALE = 2.5;
/** Cells beyond the edge kept laid out, so a quick pan never shows a hole. */
const OVERSCAN = 1;

/** How far each column starts below the last row line — the masonry stagger. */
const columnOffset = (column: number) => hashUnit(`column:${column}`) * PITCH_Y;

const cellKey = (column: number, row: number) => `${column},${row}`;

/**
 * Hands out deal positions to cells in the order they are first seen, nearest
 * the middle of the screen first. Wherever you pan, the next unseen cards are
 * laid down there — the board has no edge, and a card is not repeated until
 * every card the search can deal has had its turn.
 */
class CellDealer {
  private positions = new Map<string, number>();
  private next = 0;

  positionOf(key: string): number | undefined {
    return this.positions.get(key);
  }

  deal(keys: string[]) {
    for (const key of keys) {
      if (!this.positions.has(key)) this.positions.set(key, this.next++);
    }
  }

  get dealt() {
    return this.next;
  }
}

interface Cell {
  key: string;
  x: number;
  y: number;
  /** Position in the deal; which card it shows follows from it. */
  position: number;
}

interface TcgCardCanvasProps {
  cards: TcgCardBrief[];
  language?: TcgLanguage;
  isLoading?: boolean;
  hasMore?: boolean;
  onNeedMore?: () => void;
  emptyMessage?: string;
  emptyAction?: React.ReactNode;
}

/**
 * The catalogue as an endless wall of cards.
 *
 * The same pan-and-zoom board the collage editor uses, laid with a staggered
 * masonry of cards that goes on in every direction: drag, scroll or pinch and
 * new cards are dealt into whatever space comes into view, fetching more of
 * the search as it runs low. Tap a card to hold it up to the light.
 */
export function TcgCardCanvas({
  cards,
  language,
  isLoading = false,
  hasMore = false,
  onNeedMore,
  emptyMessage = "No cards to show",
  emptyAction,
}: TcgCardCanvasProps) {
  const [opened, setOpened] = useState<TcgCardBrief | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [dealer] = useState(() => new CellDealer());
  const { isFavoriteCard } = useCardFavorites();

  // Which card a deal position shows. Past the end of a finished search the
  // deal wraps around; while more is coming, the cell waits for its card.
  const cardAt = useCallback(
    (position: number): TcgCardBrief | null => {
      if (position < cards.length) return cards[position];
      if (!hasMore && cards.length > 0) return cards[position % cards.length];
      return null;
    },
    [cards, hasMore],
  );
  // For the tap handler, which is set up once.
  const cardAtRef = useRef(cardAt);
  useEffect(() => {
    cardAtRef.current = cardAt;
  }, [cardAt]);

  const { viewportRef, view, setView, zoomAround, handleKey, pointerHandlers } =
    usePanZoom({
      initial: { x: 0, y: 0, scale: 0.6 },
      minScale: MIN_SCALE,
      maxScale: MAX_SCALE,
      onTap: (target) => {
        const element = target.closest<HTMLElement>("[data-deal-position]");
        if (!element) return;
        setOpened(cardAtRef.current(Number(element.dataset.dealPosition)));
      },
    });

  // Start with the first card in the middle of the screen, at a zoom that
  // shows a few columns on a phone and a wall of them on a desktop.
  const center = useCallback(() => {
    const element = viewportRef.current;
    if (!element) return;
    const { width, height } = element.getBoundingClientRect();
    const scale = Math.min(1, Math.max(0.35, width / (PITCH_X * 3.2)));
    setView({
      scale,
      x: width / 2 - (CARD_W / 2) * scale,
      y: height / 2 - (columnOffset(0) + CARD_H / 2) * scale,
    });
  }, [setView, viewportRef]);

  useEffect(() => {
    const element = viewportRef.current;
    if (!element) return;
    const measure = () => {
      const rect = element.getBoundingClientRect();
      setSize((current) =>
        current.width === rect.width && current.height === rect.height
          ? current
          : { width: rect.width, height: rect.height },
      );
    };
    measure();
    center();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [center, viewportRef]);

  // The cells on screen, dealt nearest-the-middle first.
  const cells = useMemo<Cell[]>(() => {
    if (size.width === 0) return [];
    const left = -view.x / view.scale;
    const top = -view.y / view.scale;
    const right = left + size.width / view.scale;
    const bottom = top + size.height / view.scale;
    const middleX = (left + right) / 2;
    const middleY = (top + bottom) / 2;

    const found: { key: string; x: number; y: number; distance: number }[] = [];
    const firstColumn = Math.floor(left / PITCH_X) - OVERSCAN;
    const lastColumn = Math.floor(right / PITCH_X) + OVERSCAN;
    for (let column = firstColumn; column <= lastColumn; column++) {
      const offset = columnOffset(column);
      const firstRow = Math.floor((top - offset) / PITCH_Y) - OVERSCAN;
      const lastRow = Math.floor((bottom - offset) / PITCH_Y) + OVERSCAN;
      for (let row = firstRow; row <= lastRow; row++) {
        const x = column * PITCH_X;
        const y = row * PITCH_Y + offset;
        found.push({
          key: cellKey(column, row),
          x,
          y,
          distance: Math.hypot(
            x + CARD_W / 2 - middleX,
            y + CARD_H / 2 - middleY,
          ),
        });
      }
    }

    dealer.deal(
      found
        .filter((cell) => dealer.positionOf(cell.key) === undefined)
        .sort((a, b) => a.distance - b.distance)
        .map((cell) => cell.key),
    );

    return found.map(({ key, x, y }) => ({
      key,
      x,
      y,
      position: dealer.positionOf(key) ?? 0,
    }));
  }, [view, size, dealer]);

  // Ask for the next page before the deal runs past what has been fetched.
  const dealt = dealer.dealt;
  useEffect(() => {
    if (hasMore && dealt + 24 > cards.length) onNeedMore?.();
  }, [dealt, cards.length, hasMore, onNeedMore]);

  const sharp = view.scale >= 0.9;

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (handleKey(event)) return;
    if (event.key === "0") center();
  };

  if (!isLoading && cards.length === 0) {
    return (
      <div className="flex size-full flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="text-sm text-muted-foreground">{emptyMessage}</p>
        {emptyAction}
      </div>
    );
  }

  return (
    <div className="relative size-full">
      {/* biome-ignore lint/a11y/noStaticElementInteractions: a pan-and-zoom surface; every card on it also opens from a tap or the keyboard. */}
      <div
        ref={viewportRef}
        // biome-ignore lint/a11y/noNoninteractiveTabindex: focusable so the arrow keys pan and +/- zoom.
        tabIndex={0}
        role="application"
        aria-roledescription="canvas"
        aria-label="Card canvas. Drag to move around, pinch or use plus and minus to zoom, tap a card to look closer."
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
          {cells.map((cell) => {
            const card = cardAt(cell.position);
            const src = card
              ? cardImageUrl(card.image, sharp ? "high" : "low", "webp")
              : null;
            return (
              <div
                key={cell.key}
                data-deal-position={card ? cell.position : undefined}
                className={cn(
                  "absolute overflow-hidden rounded-[4.76%/3.41%] bg-foreground/5 shadow-[0_6px_24px_rgba(0,0,0,0.18)]",
                  card && "cursor-pointer",
                  !card && "animate-pulse",
                )}
                style={{
                  left: cell.x,
                  top: cell.y,
                  width: CARD_W,
                  height: CARD_H,
                }}
              >
                {src && card && (
                  <>
                    {/* biome-ignore lint/performance/noImgElement: hundreds of scans on a transformed layer; the image optimiser adds nothing here. */}
                    <img
                      src={src}
                      alt={card.name}
                      draggable={false}
                      decoding="async"
                      className="pointer-events-none size-full object-cover"
                    />
                    {isFavoriteCard(card.id) && (
                      <span
                        aria-hidden="true"
                        className="absolute right-2 top-2 size-3 rounded-full bg-rose-500 ring-2 ring-white"
                      />
                    )}
                  </>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="absolute bottom-3 right-3 z-10 flex items-center gap-0.5 rounded-lg border bg-background/90 p-1 shadow-lg backdrop-blur">
        <Button
          size="icon"
          variant="ghost"
          className="size-8"
          onClick={() => zoomAround(1 / 1.25)}
          aria-label="Zoom out"
        >
          <Minus className="size-4" />
        </Button>
        <span className="w-11 text-center text-[11px] tabular-nums text-muted-foreground">
          {Math.round(view.scale * 100)}%
        </span>
        <Button
          size="icon"
          variant="ghost"
          className="size-8"
          onClick={() => zoomAround(1.25)}
          aria-label="Zoom in"
        >
          <Plus className="size-4" />
        </Button>
        <Button
          size="icon"
          variant="ghost"
          className="size-8"
          onClick={center}
          title="Back to the first card"
          aria-label="Back to the first card"
        >
          <Crosshair className="size-4" />
        </Button>
      </div>

      <div className="pointer-events-none absolute bottom-3 left-3 z-10 hidden rounded-md bg-background/80 px-2 py-1 text-[10px] text-muted-foreground backdrop-blur sm:block">
        {dealt} cards laid · drag to explore · pinch or ⌘ scroll to zoom
      </div>

      <TcgCardLightbox
        card={opened}
        language={language}
        onClose={() => setOpened(null)}
      />
    </div>
  );
}
