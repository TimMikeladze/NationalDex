"use client";

import { Copy, Heart, LayoutDashboard, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import Link from "@/components/link";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { useCardFavorites } from "@/hooks/use-card-favorites";
import { toCollageCard, useCollages } from "@/hooks/use-collages";
import {
  backgroundCss,
  COLUMN_WIDTH,
  type Collage,
  frameAspect,
  layoutCollage,
} from "@/lib/collage";
import { cardImageUrl } from "@/types/tcg";

/**
 * Every collage on this device, and a way into a new one — blank, or already
 * filled with the cards you have favourited.
 */
export default function CollagesPage() {
  const router = useRouter();
  const { collages, isLoaded, createCollage, deleteCollage, duplicateCollage } =
    useCollages();
  const { favoriteCards } = useCardFavorites();
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  const sorted = useMemo(
    () => [...collages].sort((a, b) => b.updatedAt - a.updatedAt),
    [collages],
  );

  const startBlank = () => {
    const collage = createCollage(`Collage ${collages.length + 1}`);
    router.push(`/collages/${collage.id}`);
  };

  const startFromFavorites = () => {
    const collage = createCollage(
      "Favorites",
      favoriteCards.map((card) => toCollageCard(card)),
    );
    router.push(`/collages/${collage.id}`);
  };

  return (
    <div className="p-4 md:p-6">
      <div className="mb-6 flex items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-medium">collages</h1>
          <p className="text-xs text-muted-foreground">
            {collages.length} collage{collages.length === 1 ? "" : "s"} on this
            device
          </p>
        </div>
        <div className="flex items-center gap-2">
          {favoriteCards.length > 0 && (
            <Button
              size="sm"
              variant="ghost"
              onClick={startFromFavorites}
              title="Start with every card you've favorited"
            >
              <Heart className="size-4" />
              <span className="ml-1 hidden sm:inline">from favorites</span>
            </Button>
          )}
          <Button size="sm" variant="outline" onClick={startBlank}>
            <Plus className="size-4" />
            new collage
          </Button>
        </div>
      </div>

      {!isLoaded ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton
              key={`collage-skeleton-${index}`}
              className="aspect-[3/4]"
            />
          ))}
        </div>
      ) : sorted.length === 0 ? (
        <div className="flex flex-col items-center gap-4 border border-dashed px-6 py-16 text-center">
          <LayoutDashboard
            className="size-6 text-muted-foreground"
            strokeWidth={1.5}
          />
          <div className="space-y-1">
            <p className="text-sm font-medium">No collages yet</p>
            <p className="mx-auto max-w-md text-xs leading-relaxed text-muted-foreground">
              Lay cards out as a masonry wall on an endless canvas — mix sizes,
              tilt them, pick a background — then save it as an image or as a
              wallpaper sized for your phone, tablet or desktop.
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            <Button size="sm" variant="outline" onClick={startBlank}>
              <Plus className="size-4" />
              start a collage
            </Button>
            {favoriteCards.length > 0 && (
              <Button size="sm" variant="ghost" onClick={startFromFavorites}>
                <Heart className="size-4" />
                use my {favoriteCards.length} favorites
              </Button>
            )}
          </div>
        </div>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
          {sorted.map((collage) => (
            <li key={collage.id}>
              <CollageCard
                collage={collage}
                onDuplicate={() => {
                  if (duplicateCollage(collage.id)) {
                    toast.success(`Copied ${collage.name}`);
                  }
                }}
                onDelete={() => setConfirmDelete(collage.id)}
              />
            </li>
          ))}
        </ul>
      )}

      <Dialog
        open={confirmDelete !== null}
        onOpenChange={(open) => {
          if (!open) setConfirmDelete(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete this collage?</DialogTitle>
            <DialogDescription>
              It is removed from this device. Images you exported are kept.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setConfirmDelete(null)}
            >
              cancel
            </Button>
            <Button
              size="sm"
              variant="destructive"
              onClick={() => {
                if (confirmDelete) deleteCollage(confirmDelete);
                setConfirmDelete(null);
              }}
            >
              delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** Most tiles a thumbnail draws — enough to read as the wall it is. */
const THUMBNAIL_TILES = 40;

function CollageCard({
  collage,
  onDuplicate,
  onDelete,
}: {
  collage: Collage;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  // "This device" has no screen to measure here; a phone's shape stands in.
  const layout = useMemo(
    () =>
      layoutCollage(
        collage.cards,
        collage.settings,
        frameAspect(collage.settings.frame),
      ),
    [collage.cards, collage.settings],
  );

  // The thumbnail is a fixed 3:4 box; the wall is scaled to its width and
  // cropped below, the way the start of a long scroll looks.
  const boxAspect = 4 / 3;
  const visibleHeight = Math.min(layout.height, layout.width * boxAspect);

  return (
    <div className="group relative">
      <Link href={`/collages/${collage.id}`} className="block space-y-2">
        <div
          className="relative aspect-[3/4] overflow-hidden border"
          style={{ background: backgroundCss(collage.settings.background) }}
        >
          <div
            className="absolute left-0 top-0 origin-top-left"
            style={{
              width: layout.width,
              height: visibleHeight,
              // Percentages of the box, so no measuring is needed.
              transform: "scale(var(--thumb-scale))",
            }}
          >
            {layout.tiles.slice(0, THUMBNAIL_TILES).map((tile) => {
              const src = cardImageUrl(tile.card.image, "low", "webp");
              if (tile.y > visibleHeight) return null;
              return (
                <div
                  key={tile.key}
                  className="absolute overflow-hidden bg-neutral-500/30"
                  style={{
                    left: tile.x,
                    top: tile.y,
                    width: tile.width,
                    height: tile.height,
                    transform: `rotate(${tile.rotation}deg)`,
                    borderRadius: layout.radius * (tile.width / COLUMN_WIDTH),
                  }}
                >
                  {src && (
                    // biome-ignore lint/performance/noImgElement: scaled-down scans inside a CSS-transformed thumbnail.
                    <img
                      src={src}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      className="size-full object-cover"
                    />
                  )}
                </div>
              );
            })}
          </div>
          <ThumbScale width={layout.width} />
        </div>
        <div className="px-0.5">
          <p className="truncate text-sm">{collage.name}</p>
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
            {collage.cards.length} card{collage.cards.length === 1 ? "" : "s"}
          </p>
        </div>
      </Link>

      <div className="absolute right-1 top-1 flex items-center gap-0.5 rounded-md bg-background/85 backdrop-blur transition-opacity md:opacity-0 md:focus-within:opacity-100 md:group-hover:opacity-100">
        <button
          type="button"
          onClick={onDuplicate}
          title={`Duplicate ${collage.name}`}
          aria-label={`Duplicate ${collage.name}`}
          className="p-1.5 text-muted-foreground transition-colors hover:text-foreground"
        >
          <Copy className="size-3.5" />
        </button>
        <button
          type="button"
          onClick={onDelete}
          title={`Delete ${collage.name}`}
          aria-label={`Delete ${collage.name}`}
          className="p-1.5 text-muted-foreground transition-colors hover:text-destructive"
        >
          <Trash2 className="size-3.5" />
        </button>
      </div>
    </div>
  );
}

/**
 * Sets `--thumb-scale` on the thumbnail box from its rendered width, so the
 * wall inside scales to fit whatever column width the grid gives it.
 */
function ThumbScale({ width }: { width: number }) {
  return (
    <span
      aria-hidden="true"
      className="absolute inset-0 -z-10"
      ref={(element) => {
        const box = element?.parentElement;
        if (!box) return;
        const apply = () =>
          box.style.setProperty(
            "--thumb-scale",
            String(box.clientWidth / width),
          );
        apply();
        const observer = new ResizeObserver(apply);
        observer.observe(box);
        return () => observer.disconnect();
      }}
    />
  );
}
