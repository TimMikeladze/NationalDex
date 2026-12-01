"use client";

import { Shuffle, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import {
  BACKGROUND_PRESETS,
  backgroundCss,
  COLLAGE_FRAMES,
  COLLAGE_LIMITS,
  type CollageBackground,
  type CollageSettings,
} from "@/lib/collage";
import { cn } from "@/lib/utils";

interface CollageStylePanelProps {
  settings: CollageSettings;
  cardCount: number;
  onChange: (settings: Partial<CollageSettings>) => void;
  onShuffle: () => void;
  onRemix: () => void;
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-3">
      <h3 className="text-[10px] uppercase tracking-wider text-muted-foreground">
        {title}
      </h3>
      {children}
    </section>
  );
}

function SliderRow({
  label,
  value,
  display,
  min,
  max,
  step,
  onChange,
}: {
  label: string;
  value: number;
  display: string;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-xs">
        <span>{label}</span>
        <span className="tabular-nums text-muted-foreground">{display}</span>
      </div>
      <Slider
        value={[value]}
        min={min}
        max={max}
        step={step}
        onValueChange={([next]) => onChange(next)}
        aria-label={label}
      />
    </div>
  );
}

const sameBackground = (a: CollageBackground, b: CollageBackground) =>
  a.angle === b.angle &&
  a.colors.length === b.colors.length &&
  a.colors.every(
    (color, index) => color.toLowerCase() === b.colors[index]?.toLowerCase(),
  );

/** Everything about how the wall looks, apart from which cards are on it. */
export function CollageStylePanel({
  settings,
  cardCount,
  onChange,
  onShuffle,
  onRemix,
}: CollageStylePanelProps) {
  const { background } = settings;
  const fixedFrame = settings.frame !== "fit";
  const [from, to] = background.colors;

  return (
    <div className="space-y-7 px-4 pb-6">
      <Section title="frame">
        <div className="grid grid-cols-3 gap-1.5">
          {COLLAGE_FRAMES.map((frame) => (
            <button
              key={frame.id}
              type="button"
              onClick={() => onChange({ frame: frame.id })}
              className={cn(
                "rounded-md border px-2 py-1.5 text-left transition-colors",
                settings.frame === frame.id
                  ? "border-foreground bg-muted"
                  : "hover:bg-muted",
              )}
            >
              <span className="block text-xs">{frame.label}</span>
              <span className="block truncate text-[10px] text-muted-foreground">
                {frame.hint}
              </span>
            </button>
          ))}
        </div>
        {fixedFrame && (
          <div className="flex items-center justify-between gap-3 text-xs">
            <label htmlFor="collage-fill">
              repeat cards to fill
              <span className="block text-[10px] text-muted-foreground">
                no gaps at the edges — best for wallpapers
              </span>
            </label>
            <Switch
              id="collage-fill"
              checked={settings.fill}
              onCheckedChange={(fill) => onChange({ fill })}
            />
          </div>
        )}
      </Section>

      <Section title="layout">
        <SliderRow
          label="columns"
          value={settings.columns}
          display={String(settings.columns)}
          min={COLLAGE_LIMITS.columns.min}
          max={COLLAGE_LIMITS.columns.max}
          step={1}
          onChange={(columns) => onChange({ columns })}
        />
        <SliderRow
          label="gap"
          value={settings.gap}
          display={`${settings.gap}`}
          min={COLLAGE_LIMITS.gap.min}
          max={COLLAGE_LIMITS.gap.max}
          step={2}
          onChange={(gap) => onChange({ gap })}
        />
        <SliderRow
          label="margin"
          value={settings.padding}
          display={`${settings.padding}`}
          min={COLLAGE_LIMITS.padding.min}
          max={COLLAGE_LIMITS.padding.max}
          step={4}
          onChange={(padding) => onChange({ padding })}
        />
        <SliderRow
          label="stagger"
          value={settings.stagger}
          display={`${Math.round(settings.stagger * 100)}%`}
          min={COLLAGE_LIMITS.stagger.min}
          max={COLLAGE_LIMITS.stagger.max}
          step={0.05}
          onChange={(stagger) => onChange({ stagger })}
        />
        <div className="grid grid-cols-2 gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={onRemix}
            disabled={cardCount === 0}
            title="Make a few cards wider, at random"
          >
            <Sparkles className="size-3.5" /> remix sizes
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={onShuffle}
            disabled={cardCount < 2}
          >
            <Shuffle className="size-3.5" /> shuffle
          </Button>
        </div>
      </Section>

      <Section title="cards">
        <SliderRow
          label="corners"
          value={settings.radius}
          display={`${Math.round((settings.radius / COLLAGE_LIMITS.radius.max) * 100)}%`}
          min={COLLAGE_LIMITS.radius.min}
          max={COLLAGE_LIMITS.radius.max}
          step={0.005}
          onChange={(radius) => onChange({ radius })}
        />
        <SliderRow
          label="tilt"
          value={settings.tilt}
          display={`±${settings.tilt}°`}
          min={COLLAGE_LIMITS.tilt.min}
          max={COLLAGE_LIMITS.tilt.max}
          step={0.5}
          onChange={(tilt) => onChange({ tilt })}
        />
        <SliderRow
          label="shadow"
          value={settings.shadow}
          display={`${Math.round(settings.shadow * 100)}%`}
          min={COLLAGE_LIMITS.shadow.min}
          max={COLLAGE_LIMITS.shadow.max}
          step={0.05}
          onChange={(shadow) => onChange({ shadow })}
        />
      </Section>

      <Section title="background">
        <div className="grid grid-cols-5 gap-2 sm:grid-cols-9">
          {BACKGROUND_PRESETS.map((preset) => (
            <button
              key={preset.name}
              type="button"
              title={preset.name}
              aria-label={`${preset.name} background`}
              aria-pressed={sameBackground(preset.value, background)}
              onClick={() => onChange({ background: preset.value })}
              className={cn(
                "aspect-square rounded-md border ring-offset-2 ring-offset-background transition-shadow",
                sameBackground(preset.value, background) &&
                  "ring-2 ring-foreground",
              )}
              style={{ background: backgroundCss(preset.value) }}
            />
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <label className="flex items-center gap-2">
            <input
              type="color"
              value={from}
              onChange={(event) =>
                onChange({
                  background: {
                    ...background,
                    colors: to
                      ? [event.target.value, to]
                      : [event.target.value],
                  },
                })
              }
              className="size-8 cursor-pointer rounded border bg-transparent p-0.5"
            />
            {to ? "from" : "colour"}
          </label>
          {to && (
            <label className="flex items-center gap-2">
              <input
                type="color"
                value={to}
                onChange={(event) =>
                  onChange({
                    background: {
                      ...background,
                      colors: [from, event.target.value],
                    },
                  })
                }
                className="size-8 cursor-pointer rounded border bg-transparent p-0.5"
              />
              to
            </label>
          )}
          <div className="ml-auto flex items-center gap-2">
            <label htmlFor="collage-gradient">gradient</label>
            <Switch
              id="collage-gradient"
              checked={Boolean(to)}
              onCheckedChange={(on) =>
                onChange({
                  background: {
                    ...background,
                    colors: on
                      ? [from, from === "#ffffff" ? "#bae6fd" : "#ffffff"]
                      : [from],
                  },
                })
              }
            />
          </div>
        </div>

        {to && (
          <SliderRow
            label="angle"
            value={background.angle}
            display={`${background.angle}°`}
            min={0}
            max={360}
            step={5}
            onChange={(angle) =>
              onChange({ background: { ...background, angle } })
            }
          />
        )}
      </Section>
    </div>
  );
}
