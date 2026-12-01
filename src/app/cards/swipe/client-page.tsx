"use client";

import { ChevronLeft } from "lucide-react";
import { Suspense } from "react";
import Link from "@/components/link";
import { CanvasIcon, CardsIcon } from "@/components/navigation/app-icons";
import { TcgSwipeDeck } from "@/components/tcg";
import { Button } from "@/components/ui/button";
import { useCardDeal } from "../use-card-deal";

export function SwipePageClient() {
  return (
    <Suspense fallback={<SwipeSkeleton />}>
      <SwipeBrowser />
    </Suspense>
  );
}

/**
 * The card catalogue, one card at a time. It reads the same query string the
 * grid writes, so narrowing a search on `/cards` and then coming here deals you
 * exactly the cards you were looking at.
 */
function SwipeBrowser() {
  const {
    cards,
    language,
    game,
    pocketSetIds,
    isLoading,
    hasNextPage,
    loadMore,
    scopeIsLive,
    gridHref,
    backToGrid,
    backToCard,
    everySetHref,
    otherModeHref,
  } = useCardDeal("swipe");

  return (
    // `--app-content-height` is the room the shell has already worked out for
    // this device and this chrome, so the deck fills the screen exactly rather
    // than guessing at the toolbars. The floor keeps the deck usable but can
    // never outgrow that room: a short landscape phone deals a smaller card
    // instead of one you would have to scroll to.
    //
    // `overflow-x-clip` rather than hidden: a thrown card travels well past the
    // edge, and it must not be able to widen the page or raise a scrollbar on
    // its way out — but clipping must not turn this into a scroll container.
    <div className="mx-auto flex h-(--app-content-height) min-h-[min(26rem,var(--app-content-height))] w-full max-w-lg flex-col gap-3 overflow-x-clip px-4 py-3 md:px-6">
      {/* The way back, and nothing else. The title said what the screen you
          are looking at plainly is, and favorites is a tab away in the bottom
          nav — both were taking room from the card, which is the whole screen. */}
      <div className="flex shrink-0 items-center justify-end">
        {backToCard && (
          <Button variant="ghost" size="sm" asChild className="mr-auto">
            <Link href={backToCard} title="Back to the card you came from">
              <ChevronLeft className="size-4" />
              card
            </Link>
          </Button>
        )}
        <Button variant="ghost" size="sm" asChild>
          <Link
            href={otherModeHref}
            title="See these cards on an endless canvas"
          >
            <CanvasIcon className="size-4" />
            <span className="sr-only sm:not-sr-only sm:ml-1.5">canvas</span>
          </Link>
        </Button>
        <Button variant="ghost" size="sm" asChild>
          <Link href={backToGrid} title="Back to the card grid">
            <CardsIcon className="size-4" />
            <span className="sr-only sm:not-sr-only sm:ml-1.5">grid</span>
          </Link>
        </Button>
      </div>

      <div className="flex min-h-0 flex-1">
        <TcgSwipeDeck
          cards={cards}
          pocketSetIds={pocketSetIds}
          language={language}
          showGame={game === "all"}
          // Waiting on the set list is still loading, and the deck must not
          // report an empty search in the meantime.
          isLoading={isLoading}
          hasMore={hasNextPage}
          onNeedMore={loadMore}
          emptyMessage="No cards match these filters"
          emptyAction={
            <Button variant="outline" size="sm" asChild>
              <Link href={gridHref}>change filters</Link>
            </Button>
          }
          // Reaching the end of the newest sets is a good moment to offer the
          // rest of the catalogue, rather than only "start over".
          exhaustedAction={
            scopeIsLive ? (
              <Button variant="ghost" size="sm" asChild>
                <Link href={everySetHref}>keep swiping through every set</Link>
              </Button>
            ) : undefined
          }
        />
      </div>
    </div>
  );
}

function SwipeSkeleton() {
  return (
    <div className="mx-auto flex h-full w-full max-w-lg flex-col items-center px-4 py-3 md:px-6">
      <div className="aspect-[63/88] h-full max-w-full animate-pulse rounded-xl bg-muted" />
    </div>
  );
}
