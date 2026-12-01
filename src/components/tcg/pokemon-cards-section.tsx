"use client";

import { ArrowRight } from "lucide-react";
import { useMemo, useState } from "react";
import Link from "@/components/link";
import { Skeleton } from "@/components/ui/skeleton";
import { useCardsByDexId, usePocketSetIds } from "@/hooks/use-tcg";
import type { TcgGame, TcgLanguage } from "@/types/tcg";
import {
  DEFAULT_TCG_LANGUAGE,
  TCG_GAME_FULL_LABELS,
  TCG_GAME_LABELS,
  withTcgLanguage,
} from "@/types/tcg";
import { TcgCardLightbox } from "./tcg-card-lightbox";
import { TcgCardTile } from "./tcg-card-tile";
import { Chip, SectionLabel } from "./tcg-chip";

const SKELETON_KEYS = Array.from(
  { length: 6 },
  (_, i) => `pokemon-card-skeleton-${i}`,
);

/** A rail holds plenty without turning the Pokemon page into a card page. */
const RAIL_LIMIT = 24;

type GameFilter = "all" | TcgGame;

interface PokemonCardsSectionProps {
  /** National Dex number — the key both databases share. */
  dexId: number;
  pokemonName: string;
  /** Left out of the rail — the card whose page this rail sits on. */
  excludeCardId?: string;
  /** Catalogue to read, carried into every link out. */
  language?: TcgLanguage;
  /** Heading; defaults to "trading cards". */
  title?: string;
  /**
   * Every card in the rail rather than the first few, with no TCG / Pocket
   * chips — for a card page, where the rail is the whole answer to "what
   * else is there of this Pokemon".
   */
  showAll?: boolean;
}

/**
 * The trading cards printed for a Pokemon, across the physical game and TCG
 * Pocket. Cards are matched on National Dex number, so every form of a species
 * lands on the same set of cards. They scroll sideways: a Pokemon can have a
 * hundred prints, and none of them should push the rest of the page away.
 */
export function PokemonCardsSection({
  dexId,
  pokemonName,
  excludeCardId,
  language = DEFAULT_TCG_LANGUAGE,
  title = "trading cards",
  showAll = false,
}: PokemonCardsSectionProps) {
  const pocketSetIds = usePocketSetIds(language);
  const {
    cards: allCards,
    byGame: allByGame,
    isLoading,
    isError,
  } = useCardsByDexId(dexId, language);
  const cards = useMemo(
    () =>
      excludeCardId
        ? allCards.filter((card) => card.id !== excludeCardId)
        : allCards,
    [allCards, excludeCardId],
  );
  const byGame = useMemo(
    () =>
      excludeCardId
        ? {
            tcg: allByGame.tcg.filter((card) => card.id !== excludeCardId),
            pocket: allByGame.pocket.filter(
              (card) => card.id !== excludeCardId,
            ),
          }
        : allByGame,
    [allByGame, excludeCardId],
  );
  const browseHref = withTcgLanguage(`/cards?dexId=${dexId}`, language);
  const [game, setGame] = useState<GameFilter>("all");
  const [peekIndex, setPeekIndex] = useState<number | null>(null);

  const availableGames = useMemo(() => {
    const games: GameFilter[] = ["all"];
    if (byGame.tcg.length > 0) games.push("tcg");
    if (byGame.pocket.length > 0) games.push("pocket");
    return games;
  }, [byGame]);

  const visibleCards = game === "all" ? cards : byGame[game];
  const shown = showAll ? visibleCards : visibleCards.slice(0, RAIL_LIMIT);
  const hasMore = visibleCards.length > shown.length;

  if (isError) return null;

  if (!isLoading && cards.length === 0) {
    if (showAll) return null;
    return (
      <section className="space-y-2">
        <SectionLabel>trading cards</SectionLabel>
        <p className="text-xs text-muted-foreground">
          No trading cards found for {pokemonName}.
        </p>
      </section>
    );
  }

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <SectionLabel>
          {title}
          {cards.length > 0 ? ` (${cards.length})` : ""}
        </SectionLabel>
        {cards.length > 0 && (
          <Link
            href={browseHref}
            className="inline-flex shrink-0 items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-foreground"
          >
            {showAll ? "show all" : "browse"}
            <ArrowRight className="size-3" />
          </Link>
        )}
      </div>

      {!showAll && availableGames.length > 2 && (
        <div className="flex flex-wrap gap-1">
          {availableGames.map((option) => (
            <Chip
              key={option}
              selected={game === option}
              title={
                option === "all" ? undefined : TCG_GAME_FULL_LABELS[option]
              }
              onClick={() => setGame(option)}
            >
              {option === "all" ? "All" : TCG_GAME_LABELS[option]}
              <span className="ml-1 tabular-nums opacity-60">
                {option === "all" ? cards.length : byGame[option].length}
              </span>
            </Chip>
          ))}
        </div>
      )}

      {/* Bleeds to the page edge so the rail reads as scrollable on a phone */}
      <div className="-mx-4 overflow-x-auto px-4 pb-1 md:mx-0 md:px-0">
        <div className="flex w-max snap-x snap-mandatory gap-2 md:gap-3">
          {isLoading && cards.length === 0
            ? SKELETON_KEYS.map((key) => (
                <div key={key} className="w-28 shrink-0 space-y-1.5 sm:w-32">
                  <Skeleton className="aspect-[63/88] w-full" />
                  <Skeleton className="h-3 w-3/4" />
                </div>
              ))
            : shown.map((card, index) => (
                <TcgCardTile
                  key={card.id}
                  card={card}
                  pocketSetIds={pocketSetIds}
                  showGame={game === "all"}
                  onPeek={() => setPeekIndex(index)}
                  className="w-28 shrink-0 snap-start sm:w-32"
                />
              ))}

          {(hasMore || (showAll && cards.length > 0)) && (
            <Link
              href={browseHref}
              className="flex w-28 shrink-0 snap-start flex-col items-center justify-center gap-1.5 border border-dashed text-center text-xs text-muted-foreground transition-colors hover:bg-muted/50 hover:text-foreground sm:w-32"
              style={{ aspectRatio: "63 / 88" }}
            >
              <ArrowRight className="size-4" />
              {hasMore
                ? `${visibleCards.length - shown.length} more`
                : "show all"}
            </Link>
          )}
        </div>
      </div>

      <TcgCardLightbox
        card={peekIndex === null ? null : (shown[peekIndex] ?? null)}
        language={language}
        onClose={() => setPeekIndex(null)}
        onPrevious={
          peekIndex !== null && peekIndex > 0
            ? () => setPeekIndex(peekIndex - 1)
            : undefined
        }
        onNext={
          peekIndex !== null && peekIndex < shown.length - 1
            ? () => setPeekIndex(peekIndex + 1)
            : undefined
        }
      />
    </section>
  );
}
