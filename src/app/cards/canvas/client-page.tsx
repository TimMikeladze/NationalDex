"use client";

import { ChevronLeft } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import Link from "@/components/link";
import { CardsIcon, SwipeIcon } from "@/components/navigation/app-icons";
import { TcgCardCanvas } from "@/components/tcg";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useCardDeal } from "../use-card-deal";

export function CanvasPageClient() {
  return (
    <Suspense
      fallback={
        <Skeleton className="h-(--app-content-height) w-full rounded-none" />
      }
    >
      <CanvasBrowser />
    </Suspense>
  );
}

/**
 * The card catalogue as an endless wall. It reads the same query string as the
 * grid and the swipe deck, so a search carries between all three.
 */
function CanvasBrowser() {
  const {
    cards,
    language,
    isLoading,
    hasNextPage,
    loadMore,
    gridHref,
    backToGrid,
    backToCard,
    otherModeHref,
  } = useCardDeal("canvas");
  // A new search is a new wall: the deal starts again from the middle.
  const searchKey = useSearchParams().toString();

  return (
    <div className="flex h-(--app-content-height) flex-col">
      <div className="flex shrink-0 items-center gap-1 border-b px-2 py-1.5 sm:px-4">
        {backToCard && (
          <Button variant="ghost" size="sm" asChild>
            <Link href={backToCard} title="Back to the card you came from">
              <ChevronLeft className="size-4" />
              card
            </Link>
          </Button>
        )}
        <div className="ml-auto flex items-center gap-1">
          <Button variant="ghost" size="sm" asChild>
            <Link
              href={otherModeHref}
              title="Swipe through these cards instead"
            >
              <SwipeIcon className="size-4" />
              <span className="ml-1">swipe</span>
            </Link>
          </Button>
          <Button variant="ghost" size="sm" asChild>
            <Link href={backToGrid} title="Back to the card grid">
              <CardsIcon className="size-4" />
              <span className="ml-1">grid</span>
            </Link>
          </Button>
        </div>
      </div>

      <div className="min-h-0 flex-1">
        <TcgCardCanvas
          key={searchKey}
          cards={cards}
          language={language}
          isLoading={isLoading}
          hasMore={hasNextPage}
          onNeedMore={loadMore}
          emptyMessage="No cards match these filters"
          emptyAction={
            <Button variant="outline" size="sm" asChild>
              <Link href={gridHref}>change filters</Link>
            </Button>
          }
        />
      </div>
    </div>
  );
}
