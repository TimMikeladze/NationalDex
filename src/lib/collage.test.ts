import { describe, expect, test } from "bun:test";
import {
  CARD_ASPECT,
  COLUMN_WIDTH,
  type CollageCard,
  DEFAULT_COLLAGE_SETTINGS,
  gradientLine,
  layoutCollage,
  MAX_TILES,
  reviveCollage,
} from "./collage";

const card = (uid: string, span: 1 | 2 | 3 = 1): CollageCard => ({
  uid,
  id: `set-${uid}`,
  name: uid,
  localId: "1",
  span,
});

const settings = { ...DEFAULT_COLLAGE_SETTINGS, gap: 10, padding: 20 };

describe("layoutCollage", () => {
  test("fills columns left to right, then the shortest", () => {
    const layout = layoutCollage(
      ["a", "b", "c", "d"].map((id) => card(id)),
      { ...settings, columns: 3 },
      null,
    );
    const [a, b, c, d] = layout.tiles;
    expect([a.x, b.x, c.x]).toEqual([20, 270, 520]);
    expect(a.y).toBe(20);
    expect(d.x).toBe(20);
    expect(d.y).toBeCloseTo(20 + COLUMN_WIDTH * CARD_ASPECT + 10);
    expect(layout.width).toBe(20 * 2 + 3 * COLUMN_WIDTH + 2 * 10);
    expect(layout.height).toBeCloseTo(d.y + d.height + 20);
  });

  test("a wide card spans columns and drops below both", () => {
    const layout = layoutCollage(
      [card("a"), card("wide", 2)],
      { ...settings, columns: 3 },
      null,
    );
    const wide = layout.tiles[1];
    // Columns 1 and 2 are free, so it goes there rather than under "a".
    expect(wide.x).toBe(20 + COLUMN_WIDTH + 10);
    expect(wide.y).toBe(20);
    expect(wide.width).toBe(2 * COLUMN_WIDTH + 10);
    expect(wide.height).toBeCloseTo(wide.width * CARD_ASPECT);
  });

  test("a span wider than the wall is clamped to it", () => {
    const layout = layoutCollage(
      [card("a", 3)],
      { ...settings, columns: 2 },
      null,
    );
    expect(layout.tiles[0].width).toBe(2 * COLUMN_WIDTH + 10);
  });

  test("a fixed frame with fill repeats cards to the bottom edge", () => {
    const layout = layoutCollage(
      [card("a"), card("b")],
      { ...settings, columns: 3, fill: true },
      2,
    );
    expect(layout.height).toBe(layout.width * 2);
    expect(layout.tiles.length).toBeGreaterThan(2);
    const keys = new Set(layout.tiles.map((tile) => tile.key));
    expect(keys.size).toBe(layout.tiles.length);
    for (let column = 0; column < 3; column++) {
      const x = 20 + column * (COLUMN_WIDTH + 10);
      const bottom = Math.max(
        ...layout.tiles
          .filter((tile) => tile.x === x)
          .map((tile) => tile.y + tile.height),
      );
      expect(bottom).toBeGreaterThanOrEqual(layout.height - 20 - 10);
    }
  });

  test("without fill a fixed frame keeps exactly the cards it was given", () => {
    const layout = layoutCollage(
      [card("a"), card("b")],
      { ...settings, fill: false },
      2,
    );
    expect(layout.tiles).toHaveLength(2);
  });

  test("fill stops at the tile cap", () => {
    const layout = layoutCollage(
      [card("a")],
      { ...settings, columns: 1, gap: 0, padding: 0, fill: true },
      10_000,
    );
    expect(layout.tiles.length).toBe(MAX_TILES);
  });

  test("tilt is stable per card and within the limit", () => {
    const cards = ["a", "b", "c"].map((id) => card(id));
    const first = layoutCollage(cards, { ...settings, tilt: 8 }, null);
    const second = layoutCollage(cards, { ...settings, tilt: 8 }, null);
    expect(first.tiles.map((t) => t.rotation)).toEqual(
      second.tiles.map((t) => t.rotation),
    );
    for (const tile of first.tiles) {
      expect(Math.abs(tile.rotation)).toBeLessThanOrEqual(8);
    }
  });

  test("an empty collage still has a frame", () => {
    const layout = layoutCollage([], settings, null);
    expect(layout.tiles).toHaveLength(0);
    expect(layout.height).toBeGreaterThan(0);
  });
});

describe("gradientLine", () => {
  test("180deg runs top to bottom through the centre", () => {
    const line = gradientLine(100, 200, 180);
    expect(line.x0).toBeCloseTo(50);
    expect(line.y0).toBeCloseTo(0);
    expect(line.x1).toBeCloseTo(50);
    expect(line.y1).toBeCloseTo(200);
  });
});

describe("reviveCollage", () => {
  test("fills in missing settings and clamps the rest", () => {
    const revived = reviveCollage({
      id: "x",
      cards: [{ uid: "u", id: "c", span: 7 }, { nope: true }],
      settings: { columns: 99, frame: "poster" },
    });
    expect(revived?.settings.columns).toBe(12);
    expect(revived?.settings.frame).toBe("fit");
    expect(revived?.settings.gap).toBe(DEFAULT_COLLAGE_SETTINGS.gap);
    expect(revived?.cards).toHaveLength(1);
    expect(revived?.cards[0].span).toBe(1);
  });

  test("rejects something that is not a collage", () => {
    expect(reviveCollage(null)).toBeNull();
    expect(reviveCollage({ name: "no id" })).toBeNull();
  });
});
