"use client";

import {
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  LayoutDashboard,
  Maximize,
  Minus,
  Palette,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSecondaryToolbar } from "@/components/app-shell";
import {
  CollageCanvas,
  type CollageCanvasHandle,
} from "@/components/collage/collage-canvas";
import { CollageCardPicker } from "@/components/collage/collage-card-picker";
import { CollageExportDialog } from "@/components/collage/collage-export-dialog";
import { CollageStylePanel } from "@/components/collage/collage-style-panel";
import Link from "@/components/link";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useCollages } from "@/hooks/use-collages";
import { type CollageSpan, frameAspect, layoutCollage } from "@/lib/collage";
import { cn } from "@/lib/utils";

type Panel = "cards" | "style" | null;

// The toolbar follows the Pokémon page's: icons until its labels fit.
const TOOLBAR_BUTTON =
  "h-9 min-w-9 shrink-0 justify-center gap-1.5 px-0 @2xl/toolbar:h-8 @2xl/toolbar:px-2";
const TOOLBAR_LABEL = "hidden whitespace-nowrap text-xs @2xl/toolbar:inline";

function useScreen() {
  const [screen, setScreen] = useState<
    { width: number; height: number; dpr: number } | undefined
  >(undefined);
  useEffect(() => {
    const read = () => {
      // iOS reports the screen unrotated; follow the window's orientation.
      const portrait = window.innerHeight >= window.innerWidth;
      const { width, height } = window.screen;
      setScreen({
        width: portrait ? Math.min(width, height) : Math.max(width, height),
        height: portrait ? Math.max(width, height) : Math.min(width, height),
        dpr: window.devicePixelRatio || 1,
      });
    };
    read();
    window.addEventListener("resize", read);
    return () => window.removeEventListener("resize", read);
  }, []);
  return screen;
}

export function CollageEditor({ collageId }: { collageId: string }) {
  const {
    isLoaded,
    getCollage,
    renameCollage,
    updateSettings,
    addCards,
    removeCard,
    removeLastCopy,
    updateCard,
    moveCard,
    duplicateCard,
    shuffleCards,
    remixSizes,
  } = useCollages();
  const collage = getCollage(collageId);
  const setSecondaryToolbar = useSecondaryToolbar();
  const canvasRef = useRef<CollageCanvasHandle>(null);
  const screen = useScreen();

  const [panel, setPanel] = useState<Panel>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [zoom, setZoom] = useState(0.5);

  // An empty collage opens on the card picker: there is nothing else to do.
  const openedEmpty = useRef(false);
  useEffect(() => {
    if (!collage || openedEmpty.current) return;
    openedEmpty.current = true;
    if (collage.cards.length === 0) setPanel("cards");
  }, [collage]);

  const layout = useMemo(() => {
    if (!collage) return null;
    return layoutCollage(
      collage.cards,
      collage.settings,
      frameAspect(collage.settings.frame, screen),
    );
  }, [collage, screen]);

  const selected = collage?.cards.find((card) => card.uid === selectedUid);
  const selectedIndex = collage?.cards.findIndex(
    (card) => card.uid === selectedUid,
  );

  // A card removed from elsewhere (the picker's minus) drops its selection.
  useEffect(() => {
    if (selectedUid && collage && !selected) setSelectedUid(null);
  }, [selectedUid, collage, selected]);

  const togglePanel = useCallback(
    (next: Exclude<Panel, null>) =>
      setPanel((current) => (current === next ? null : next)),
    [],
  );

  const name = collage?.name ?? "";
  const hasCards = (collage?.cards.length ?? 0) > 0;
  const toolbar = useMemo(() => {
    if (!collage) return null;
    return (
      <>
        <Button
          asChild
          variant="ghost"
          size="sm"
          className={cn(
            TOOLBAR_BUTTON,
            "text-muted-foreground hover:text-foreground",
          )}
          title="All collages"
          aria-label="All collages"
        >
          <Link href="/collages">
            <ChevronLeft className="size-4" />
            <span className={TOOLBAR_LABEL}>collages</span>
          </Link>
        </Button>

        <input
          value={name}
          onChange={(event) => renameCollage(collage.id, event.target.value)}
          aria-label="Collage name"
          placeholder="Untitled collage"
          className="mx-1 h-9 min-w-0 flex-1 truncate rounded-md bg-transparent px-2 text-sm outline-none transition-colors hover:bg-muted focus:bg-muted"
        />

        <div className="flex shrink-0 items-center gap-0.5 @xl/toolbar:gap-1">
          {(
            [
              ["cards", Plus, "cards", "Add cards"],
              ["style", Palette, "style", "Style"],
            ] as const
          ).map(([id, Icon, label, title]) => (
            <Button
              key={id}
              type="button"
              variant="ghost"
              size="sm"
              aria-pressed={panel === id}
              onClick={() => togglePanel(id)}
              className={cn(
                TOOLBAR_BUTTON,
                panel === id
                  ? "bg-muted text-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
              title={title}
              aria-label={title}
            >
              <Icon className="size-4" />
              <span className={TOOLBAR_LABEL}>{label}</span>
            </Button>
          ))}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setExportOpen(true)}
            disabled={!hasCards}
            className={cn(
              TOOLBAR_BUTTON,
              "text-muted-foreground hover:text-foreground",
            )}
            title="Export as an image or wallpaper"
            aria-label="Export"
          >
            <Download className="size-4" />
            <span className={TOOLBAR_LABEL}>export</span>
          </Button>
        </div>
      </>
    );
  }, [collage, name, panel, hasCards, renameCollage, togglePanel]);

  useEffect(() => {
    setSecondaryToolbar(toolbar ? { content: toolbar } : null);
  }, [toolbar, setSecondaryToolbar]);
  useEffect(() => () => setSecondaryToolbar(null), [setSecondaryToolbar]);

  if (!isLoaded) {
    return (
      <Skeleton className="h-(--app-content-height) w-full rounded-none" />
    );
  }

  if (!collage || !layout) {
    return (
      <div className="flex h-(--app-content-height) flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="text-sm text-muted-foreground">
          This collage isn&apos;t on this device.
        </p>
        <Button asChild size="sm" variant="outline">
          <Link href="/collages">all collages</Link>
        </Button>
      </div>
    );
  }

  const setSpan = (span: CollageSpan) => {
    if (selected) updateCard(collage.id, selected.uid, { span });
  };

  return (
    <div className="flex h-(--app-content-height) flex-col overflow-hidden md:flex-row">
      <div className="relative min-h-0 min-w-0 flex-1">
        <CollageCanvas
          ref={canvasRef}
          collage={collage}
          layout={layout}
          selectedUid={selectedUid}
          onSelect={setSelectedUid}
          onScaleChange={setZoom}
          bottomInset={56}
        />

        {/* Selected card */}
        {selected && (
          <div className="absolute inset-x-2 top-2 z-10 mx-auto flex w-fit max-w-[calc(100%-1rem)] items-center gap-0.5 overflow-x-auto rounded-lg border bg-background/90 p-1 shadow-lg backdrop-blur [scrollbar-width:none]">
            <span className="max-w-28 truncate px-2 text-xs">
              {selected.name}
            </span>
            <fieldset className="flex items-center rounded-md border-0 bg-muted p-0.5">
              <legend className="sr-only">Card size</legend>
              {([1, 2, 3] as const).map((span) => (
                <button
                  key={span}
                  type="button"
                  aria-pressed={selected.span === span}
                  onClick={() => setSpan(span)}
                  disabled={span > collage.settings.columns}
                  className={cn(
                    "h-7 min-w-8 rounded px-1.5 text-xs tabular-nums transition-colors disabled:opacity-30",
                    selected.span === span
                      ? "bg-background shadow-sm"
                      : "text-muted-foreground",
                  )}
                  title={`${span} column${span === 1 ? "" : "s"} wide`}
                >
                  {span}×
                </button>
              ))}
            </fieldset>
            <Button
              size="icon"
              variant="ghost"
              className="size-8"
              onClick={() => moveCard(collage.id, selected.uid, -1)}
              disabled={selectedIndex === 0}
              title="Move earlier"
              aria-label="Move earlier"
            >
              <ChevronLeft className="size-4" />
            </Button>
            <Button
              size="icon"
              variant="ghost"
              className="size-8"
              onClick={() => moveCard(collage.id, selected.uid, 1)}
              disabled={selectedIndex === collage.cards.length - 1}
              title="Move later"
              aria-label="Move later"
            >
              <ChevronRight className="size-4" />
            </Button>
            <Button
              size="icon"
              variant="ghost"
              className="size-8"
              onClick={() => duplicateCard(collage.id, selected.uid)}
              title="Duplicate"
              aria-label="Duplicate"
            >
              <Copy className="size-4" />
            </Button>
            <Button
              size="icon"
              variant="ghost"
              className="size-8 text-destructive hover:text-destructive"
              onClick={() => {
                removeCard(collage.id, selected.uid);
                setSelectedUid(null);
              }}
              title="Remove"
              aria-label="Remove"
            >
              <Trash2 className="size-4" />
            </Button>
            <Button
              size="icon"
              variant="ghost"
              className="size-8"
              onClick={() => setSelectedUid(null)}
              title="Done"
              aria-label="Deselect"
            >
              <X className="size-4" />
            </Button>
          </div>
        )}

        {/* Zoom */}
        <div className="absolute bottom-3 right-3 z-10 flex items-center gap-0.5 rounded-lg border bg-background/90 p-1 shadow-lg backdrop-blur">
          <Button
            size="icon"
            variant="ghost"
            className="size-8"
            onClick={() => canvasRef.current?.zoomBy(1 / 1.25)}
            aria-label="Zoom out"
          >
            <Minus className="size-4" />
          </Button>
          <span className="w-11 text-center text-[11px] tabular-nums text-muted-foreground">
            {Math.round(zoom * 100)}%
          </span>
          <Button
            size="icon"
            variant="ghost"
            className="size-8"
            onClick={() => canvasRef.current?.zoomBy(1.25)}
            aria-label="Zoom in"
          >
            <Plus className="size-4" />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            className="size-8"
            onClick={() => canvasRef.current?.fit()}
            title="Fit to screen"
            aria-label="Fit to screen"
          >
            <Maximize className="size-4" />
          </Button>
        </div>

        <div className="pointer-events-none absolute bottom-3 left-3 z-10 hidden rounded-md bg-background/80 px-2 py-1 text-[10px] text-muted-foreground backdrop-blur sm:block">
          {collage.cards.length} card{collage.cards.length === 1 ? "" : "s"} ·
          drag to pan · pinch or ⌘ scroll to zoom
        </div>
      </div>

      {/* The panel sits beside the canvas rather than over it, so every
          change shows on the wall as it is made. */}
      {panel && (
        <aside className="flex h-[55%] min-h-0 shrink-0 flex-col border-t bg-background md:h-auto md:w-96 md:border-t-0 md:border-l">
          <div className="flex shrink-0 items-center justify-between px-4 py-2">
            <span className="flex items-center gap-1.5 text-xs uppercase tracking-wider text-muted-foreground">
              {panel === "cards" ? (
                <LayoutDashboard className="size-3.5" />
              ) : (
                <Palette className="size-3.5" />
              )}
              {panel === "cards" ? "add cards" : "style"}
            </span>
            <Button
              size="icon"
              variant="ghost"
              className="size-8"
              onClick={() => setPanel(null)}
              aria-label="Close panel"
            >
              <X className="size-4" />
            </Button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            {panel === "cards" ? (
              <CollageCardPicker
                cards={collage.cards}
                onAdd={(cards) => addCards(collage.id, cards)}
                onRemoveOne={(cardId) => removeLastCopy(collage.id, cardId)}
              />
            ) : (
              <CollageStylePanel
                settings={collage.settings}
                cardCount={collage.cards.length}
                onChange={(settings) => updateSettings(collage.id, settings)}
                onShuffle={() => shuffleCards(collage.id)}
                onRemix={() => remixSizes(collage.id)}
              />
            )}
          </div>
        </aside>
      )}

      <CollageExportDialog
        open={exportOpen}
        onOpenChange={setExportOpen}
        collage={collage}
        layout={layout}
        screen={screen}
      />
    </div>
  );
}
