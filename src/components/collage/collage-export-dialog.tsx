"use client";

import { Download, Loader2, Share2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  type Collage,
  type CollageLayout,
  frameById,
  frameSize,
} from "@/lib/collage";
import {
  exportFileName,
  maxExportScale,
  renderCollage,
} from "@/lib/collage-export";
import { cn } from "@/lib/utils";

interface CollageExportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  collage: Collage;
  layout: CollageLayout;
  screen: { width: number; height: number; dpr: number } | undefined;
}

const FIT_SCALES = [1, 2, 3] as const;

/**
 * Turns the collage into a PNG: at a chosen sharpness for a free-form wall,
 * or at the frame's exact pixel size for a wallpaper. On a phone the share
 * sheet is the way to Photos, and from there to the lock screen.
 */
export function CollageExportDialog({
  open,
  onOpenChange,
  collage,
  layout,
  screen,
}: CollageExportDialogProps) {
  const fixed = frameSize(collage.settings.frame, screen);
  const frame = frameById(collage.settings.frame);
  const [fitScale, setFitScale] = useState<(typeof FIT_SCALES)[number]>(2);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<[number, number] | null>(null);
  const [made, setMade] = useState<{
    blob: Blob;
    url: string;
    signature: string;
  } | null>(null);

  const ceiling = maxExportScale(layout);
  const scale = fixed
    ? Math.min(fixed.width / layout.width, ceiling)
    : Math.min(fitScale, ceiling);
  const output = {
    width: Math.round(layout.width * scale),
    height: Math.round(layout.height * scale),
  };

  // An image made before the collage or the size changed is not shown.
  const signature = `${collage.updatedAt}:${scale}:${layout.width}x${layout.height}`;
  const result = open && made?.signature === signature ? made : null;

  // The blob URL goes when the image it points at is replaced or unmounted.
  useEffect(() => {
    if (!made) return;
    return () => URL.revokeObjectURL(made.url);
  }, [made]);

  const fileName = exportFileName(
    collage,
    fixed ? frame.label.replace(/\s+/g, "-") : `${fitScale}x`,
  );

  const canShareFiles = useMemo(() => {
    if (!result || typeof navigator === "undefined" || !navigator.canShare) {
      return false;
    }
    try {
      return navigator.canShare({
        files: [new File([result.blob], fileName, { type: "image/png" })],
      });
    } catch {
      return false;
    }
  }, [result, fileName]);

  const make = async () => {
    setBusy(true);
    setProgress(null);
    try {
      const blob = await renderCollage(collage, layout, {
        scale,
        onProgress: (done, total) => setProgress([done, total]),
      });
      setMade({ blob, url: URL.createObjectURL(blob), signature });
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not make the image.",
      );
    } finally {
      setBusy(false);
      setProgress(null);
    }
  };

  const download = () => {
    if (!result) return;
    const link = document.createElement("a");
    link.href = result.url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const share = async () => {
    if (!result) return;
    try {
      await navigator.share({
        files: [new File([result.blob], fileName, { type: "image/png" })],
        title: collage.name,
      });
    } catch (error) {
      if ((error as Error)?.name !== "AbortError") download();
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Export</DialogTitle>
          <DialogDescription>
            {fixed
              ? `A ${frame.label} wallpaper, ${output.width} × ${output.height}.`
              : "A PNG of the whole wall."}{" "}
            Set a fixed frame in style to make a wallpaper.
          </DialogDescription>
        </DialogHeader>

        {!fixed && (
          <div className="grid grid-cols-3 gap-1.5">
            {FIT_SCALES.map((option) => {
              const width = Math.round(
                layout.width * Math.min(option, ceiling),
              );
              const height = Math.round(
                layout.height * Math.min(option, ceiling),
              );
              return (
                <button
                  key={option}
                  type="button"
                  onClick={() => setFitScale(option)}
                  className={cn(
                    "rounded-md border px-2 py-1.5 text-left transition-colors",
                    fitScale === option
                      ? "border-foreground bg-muted"
                      : "hover:bg-muted",
                  )}
                >
                  <span className="block text-xs">
                    {option === 1 ? "standard" : option === 2 ? "sharp" : "max"}
                  </span>
                  <span className="block text-[10px] tabular-nums text-muted-foreground">
                    {width} × {height}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {scale < (fixed ? fixed.width / layout.width : fitScale) && (
          <p className="text-[11px] text-muted-foreground">
            Scaled down to {output.width} × {output.height} — the largest image
            this browser can draw.
          </p>
        )}

        <div className="flex min-h-40 items-center justify-center rounded-md border bg-muted/40 p-3">
          {result ? (
            // biome-ignore lint/performance/noImgElement: a local blob URL of the image just made.
            <img
              src={result.url}
              alt={`${collage.name} preview`}
              className="max-h-[45dvh] w-auto max-w-full object-contain shadow"
            />
          ) : busy ? (
            <span className="flex items-center gap-2 text-xs text-muted-foreground">
              <Loader2 className="size-4 animate-spin" />
              {progress
                ? `loading scans ${progress[0]}/${progress[1]}`
                : "drawing..."}
            </span>
          ) : (
            <span className="text-xs text-muted-foreground">
              {layout.tiles.length} card{layout.tiles.length === 1 ? "" : "s"},{" "}
              {output.width} × {output.height}
            </span>
          )}
        </div>

        <DialogFooter className="gap-2 sm:gap-2">
          {result ? (
            <>
              {canShareFiles && (
                <Button size="sm" variant="outline" onClick={share}>
                  <Share2 className="size-4" /> share / save to photos
                </Button>
              )}
              <Button size="sm" onClick={download}>
                <Download className="size-4" /> download png
              </Button>
            </>
          ) : (
            <Button
              size="sm"
              onClick={make}
              disabled={busy || layout.tiles.length === 0}
            >
              {busy && <Loader2 className="size-4 animate-spin" />}
              make image
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
