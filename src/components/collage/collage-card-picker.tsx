"use client";

import { Heart, Loader2, Minus, Plus, Search } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { TcgCardImage } from "@/components/tcg/tcg-card-image";
import { Chip } from "@/components/tcg/tcg-chip";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useCardFavorites } from "@/hooks/use-card-favorites";
import { toCollageCard } from "@/hooks/use-collages";
import { useTcgCardSearch } from "@/hooks/use-tcg";
import type { CollageCard } from "@/lib/collage";
import { cn } from "@/lib/utils";
import type { TcgCardBrief, TcgGame } from "@/types/tcg";
import { formatLocalId } from "@/types/tcg";

type Source = "search" | "favorites";

interface CollageCardPickerProps {
  cards: CollageCard[];
  onAdd: (cards: CollageCard[]) => void;
  onRemoveOne: (cardId: string) => void;
}

/**
 * Where cards come from: a search of the whole catalogue, or the cards you
 * already favourited. Tapping adds a card; tapping again adds another copy,
 * since a collage is as happy with five Pikachu as with one.
 */
export function CollageCardPicker({
  cards,
  onAdd,
  onRemoveOne,
}: CollageCardPickerProps) {
  const { favoriteCards, isLoaded: favoritesLoaded } = useCardFavorites();
  const [source, setSource] = useState<Source>("search");
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [game, setGame] = useState<TcgGame | null>(null);
  const loadMoreRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(query.trim()), 300);
    return () => clearTimeout(timer);
  }, [query]);

  // A browse with nothing typed opens on a shuffle — set order would show the
  // same first page of 1999 Base Set every time.
  const [seed] = useState(() => Math.floor(Math.random() * 1_000_000));
  const filters = useMemo(
    () => ({ name: debounced || undefined, game }),
    [debounced, game],
  );
  const {
    cards: results,
    isLoading,
    isError,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  } = useTcgCardSearch(filters, {
    enabled: source === "search",
    shuffleSeed: debounced ? null : seed,
  });

  useEffect(() => {
    const element = loadMoreRef.current;
    if (!element || source !== "search") return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && hasNextPage && !isFetchingNextPage) {
          void fetchNextPage();
        }
      },
      { rootMargin: "400px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [source, hasNextPage, isFetchingNextPage, fetchNextPage]);

  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const card of cards) map.set(card.id, (map.get(card.id) ?? 0) + 1);
    return map;
  }, [cards]);

  const missingFavorites = favoriteCards.filter((card) => !counts.has(card.id));

  const list: TcgCardBrief[] = source === "search" ? results : favoriteCards;

  return (
    <div className="@container flex h-full min-h-0 flex-col">
      <div className="shrink-0 space-y-2 border-b px-3 pb-3">
        <div className="flex gap-1.5">
          <Chip
            selected={source === "search"}
            onClick={() => setSource("search")}
            className="inline-flex items-center gap-1"
          >
            <Search className="size-3" /> search
          </Chip>
          <Chip
            selected={source === "favorites"}
            onClick={() => setSource("favorites")}
            className="inline-flex items-center gap-1"
          >
            <Heart className="size-3" /> favorites
            {favoritesLoaded && (
              <span className="tabular-nums opacity-60">
                {favoriteCards.length}
              </span>
            )}
          </Chip>
        </div>

        {source === "search" ? (
          <>
            <Input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Pikachu, Charizard ex, Professor..."
              aria-label="Search cards by name"
              autoComplete="off"
            />
            <div className="flex gap-1.5">
              {(
                [
                  [null, "all"],
                  ["tcg", "tcg"],
                  ["pocket", "pocket"],
                ] as const
              ).map(([value, label]) => (
                <Chip
                  key={label}
                  selected={game === value}
                  onClick={() => setGame(value)}
                >
                  {label}
                </Chip>
              ))}
            </div>
          </>
        ) : (
          <Button
            size="sm"
            variant="outline"
            className="w-full"
            disabled={missingFavorites.length === 0}
            onClick={() =>
              onAdd(missingFavorites.map((card) => toCollageCard(card)))
            }
          >
            <Plus className="size-4" />
            {missingFavorites.length === 0
              ? "every favorite is in"
              : `add ${missingFavorites.length} favorite${
                  missingFavorites.length === 1 ? "" : "s"
                }`}
          </Button>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3">
        {source === "search" && isError ? (
          <p className="py-12 text-center text-sm text-muted-foreground">
            Could not load cards right now.
          </p>
        ) : source === "search" && isLoading ? (
          <div className="flex justify-center py-12">
            <Loader2 className="size-5 animate-spin text-muted-foreground" />
          </div>
        ) : list.length === 0 ? (
          <p className="py-12 text-center text-sm text-muted-foreground">
            {source === "search"
              ? "No cards match this search."
              : "Heart cards in the card browser and they show up here."}
          </p>
        ) : (
          <div className="grid grid-cols-3 gap-2 @md:grid-cols-4">
            {list.map((card) => (
              <PickerTile
                key={card.id}
                card={card}
                count={counts.get(card.id) ?? 0}
                onAdd={() => onAdd([toCollageCard(card)])}
                onRemove={() => onRemoveOne(card.id)}
              />
            ))}
          </div>
        )}

        {source === "search" && hasNextPage && (
          <div
            ref={loadMoreRef}
            className="py-6 text-center text-xs text-muted-foreground"
          >
            loading more...
          </div>
        )}
      </div>
    </div>
  );
}

function PickerTile({
  card,
  count,
  onAdd,
  onRemove,
}: {
  card: TcgCardBrief;
  count: number;
  onAdd: () => void;
  onRemove: () => void;
}) {
  return (
    <div className="relative">
      <button
        type="button"
        onClick={onAdd}
        title={`Add ${card.name}`}
        className={cn(
          "pressable block w-full overflow-hidden rounded-[4.76%/3.41%] ring-2 ring-transparent transition-shadow",
          count > 0 && "ring-sky-400",
        )}
      >
        <TcgCardImage
          image={card.image}
          alt={card.name}
          localId={card.localId}
        />
      </button>
      {count > 0 && (
        <div className="absolute inset-x-1 bottom-6 flex items-center justify-between rounded-sm bg-background/90 px-1 backdrop-blur">
          <button
            type="button"
            onClick={onRemove}
            aria-label={`Remove one ${card.name}`}
            className="flex size-6 items-center justify-center text-muted-foreground hover:text-foreground"
          >
            <Minus className="size-3.5" />
          </button>
          <span className="text-xs font-semibold tabular-nums">{count}</span>
          <button
            type="button"
            onClick={onAdd}
            aria-label={`Add another ${card.name}`}
            className="flex size-6 items-center justify-center text-muted-foreground hover:text-foreground"
          >
            <Plus className="size-3.5" />
          </button>
        </div>
      )}
      <p className="mt-1 truncate px-0.5 text-[10px] text-muted-foreground">
        {card.name}{" "}
        <span className="tabular-nums">{formatLocalId(card.localId)}</span>
      </p>
    </div>
  );
}
