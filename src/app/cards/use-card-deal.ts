"use client";

import { useSearchParams } from "next/navigation";
import { useQueryStates } from "nuqs";
import { useCallback, useEffect, useMemo } from "react";
import { usePocketSetIds, useTcgCardSearch } from "@/hooks/use-tcg";
import type { TcgLanguage } from "@/types/tcg";
import {
  DEFAULT_TCG_LANGUAGE,
  isTcgLanguage,
  withTcgLanguage,
} from "@/types/tcg";
import {
  CARD_FILTER_PARSERS,
  type GameFilter,
  isGameFilter,
  toCardSearchFilters,
} from "./filters";
import { useCardScope } from "./use-card-scope";

/**
 * The cards a browse mode deals, read from the same query string the grid
 * writes — so a search narrowed on `/cards` carries into swipe or canvas as
 * the same cards seen another way.
 *
 * Only cards with a scan are dealt: these modes are for looking. Opened from
 * a card's page (`from`), the cards start at that one.
 */
export function useCardDeal(mode: "swipe" | "canvas") {
  const [filters] = useQueryStates(CARD_FILTER_PARSERS, {
    history: "replace",
    clearOnDefault: true,
  });
  const searchParams = useSearchParams();

  const language: TcgLanguage = isTcgLanguage(filters.lang)
    ? filters.lang
    : DEFAULT_TCG_LANGUAGE;
  const game: GameFilter = isGameFilter(filters.game) ? filters.game : "all";

  const pocketSetIds = usePocketSetIds(language);

  // The deck opens where the grid does — on the same shuffle, or on the newest
  // sets in whatever order was asked for — because the two read the same query
  // string, and the grid writes its shuffle into the link over here.
  const { scopeIsLive, scopedSetIds, fanOutSetIds, shuffleSeed, isReady } =
    useCardScope(filters, game, language);

  const searchFilters = useMemo(
    () => toCardSearchFilters(filters, scopedSetIds),
    [filters, scopedSetIds],
  );

  const {
    cards: dealtCards,
    isLoading,
    isFetchingNextPage,
    hasNextPage,
    fetchNextPage,
  } = useTcgCardSearch(searchFilters, {
    language,
    shuffleSeed,
    fanOutSetIds,
    enabled: isReady,
  });

  // A card with no scan is nothing to look at, and looking is the whole point
  // of the deck — those are left in the grid, where the stand-in at least says
  // which card is missing.
  const scanned = useMemo(
    () => dealtCards.filter((card) => Boolean(card.image)),
    [dealtCards],
  );

  const loadMore = useCallback(() => {
    if (hasNextPage && !isFetchingNextPage) void fetchNextPage();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  // Opened from a card's page (`from`), the deck starts on that card and runs
  // on through its set. The card may be pages into the set, so pages are
  // fetched until it turns up; if it never does, the deck starts at the top.
  const fromId = searchParams.get("from")?.toLowerCase() ?? null;
  const fromIndex = fromId
    ? scanned.findIndex((card) => card.id.toLowerCase() === fromId)
    : -1;
  const seeking =
    fromId !== null &&
    fromIndex === -1 &&
    (isLoading || hasNextPage || isFetchingNextPage);
  useEffect(() => {
    if (seeking && !isLoading) loadMore();
  }, [seeking, isLoading, loadMore]);

  const cards = useMemo(
    () => (fromIndex > 0 ? scanned.slice(fromIndex) : scanned),
    [scanned, fromIndex],
  );

  // Pages that were entirely scanless leave the deck short of cards it could
  // deal, so the next page is asked for straight away rather than waiting for
  // a swipe that may never come.
  useEffect(() => {
    if (cards.length === 0 && dealtCards.length > 0) loadMore();
  }, [cards.length, dealtCards.length, loadMore]);

  const gridHref = withTcgLanguage("/cards", language);
  // Going back to the grid keeps the whole search, not just the language, so
  // the two views are the same query seen two ways.
  const query = useMemo(() => {
    const params = new URLSearchParams(searchParams.toString());
    params.delete("from");
    return params.toString();
  }, [searchParams]);
  const backToGrid = query ? `/cards?${query}` : gridHref;
  const backToCard = fromId
    ? withTcgLanguage(`/cards/${fromId}`, language)
    : null;

  // The same deck, widened to the whole catalogue.
  const everySetHref = useMemo(() => {
    const params = new URLSearchParams(query);
    params.set("scope", "all");
    return `/cards/${mode}?${params.toString()}`;
  }, [query, mode]);

  return {
    cards,
    language,
    game,
    pocketSetIds,
    isLoading: isLoading || !isReady || seeking,
    hasNextPage,
    isFetchingNextPage,
    loadMore,
    scopeIsLive,
    gridHref,
    backToGrid,
    backToCard,
    everySetHref,
    /** The same cards, in the other mode. */
    otherModeHref: query
      ? `/cards/${mode === "swipe" ? "canvas" : "swipe"}?${query}`
      : `/cards/${mode === "swipe" ? "canvas" : "swipe"}`,
  };
}
