"use client";

import { useCallback, useSyncExternalStore } from "react";
import {
  type Collage,
  type CollageCard,
  type CollageSettings,
  type CollageSpan,
  DEFAULT_COLLAGE_SETTINGS,
  newCardUid,
  reviveCollage,
} from "@/lib/collage";
import type { TcgCardBrief } from "@/types/tcg";

export const COLLAGES_STORAGE_KEY = "pokedex-collages";

// =============================================================================
// Shared store — the canvas, the card picker and the style panel all edit the
// same collage at once, so they read one store rather than each keeping a copy.
// =============================================================================

interface CollagesSnapshot {
  collages: Collage[];
  isLoaded: boolean;
}

const EMPTY: Collage[] = [];
const SERVER_SNAPSHOT: CollagesSnapshot = { collages: EMPTY, isLoaded: false };

let snapshot: CollagesSnapshot = SERVER_SNAPSHOT;
const listeners = new Set<() => void>();

function readStorage(): Collage[] {
  try {
    const stored = localStorage.getItem(COLLAGES_STORAGE_KEY);
    if (!stored) return EMPTY;
    const parsed = JSON.parse(stored);
    if (!Array.isArray(parsed)) return EMPTY;
    return parsed
      .map(reviveCollage)
      .filter((collage): collage is Collage => collage !== null);
  } catch {
    return EMPTY;
  }
}

function emit() {
  for (const listener of listeners) listener();
}

function hydrate() {
  if (snapshot.isLoaded || typeof window === "undefined") return;
  snapshot = { collages: readStorage(), isLoaded: true };
}

function setCollages(next: Collage[]) {
  snapshot = { collages: next, isLoaded: true };
  try {
    localStorage.setItem(COLLAGES_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Storage can be full or blocked; the collage still updates on screen.
  }
  emit();
}

function subscribe(listener: () => void) {
  hydrate();
  listeners.add(listener);

  const onStorage = (event: StorageEvent) => {
    if (event.key !== COLLAGES_STORAGE_KEY) return;
    snapshot = { collages: readStorage(), isLoaded: true };
    emit();
  };
  window.addEventListener("storage", onStorage);

  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

const getSnapshot = () => snapshot;
const getServerSnapshot = () => SERVER_SNAPSHOT;

function mutate(id: string, change: (collage: Collage) => Collage) {
  setCollages(
    snapshot.collages.map((collage) =>
      collage.id === id
        ? { ...change(collage), updatedAt: Date.now() }
        : collage,
    ),
  );
}

export function toCollageCard(
  card: Pick<TcgCardBrief, "id" | "name" | "localId" | "image">,
  span: CollageSpan = 1,
): CollageCard {
  return {
    uid: newCardUid(),
    id: card.id,
    name: card.name,
    localId: card.localId,
    image: card.image,
    span,
  };
}

/** Moves an item, clamped to the list's ends. */
function move<T>(items: T[], from: number, to: number): T[] {
  if (from < 0 || from >= items.length) return items;
  const target = Math.max(0, Math.min(items.length - 1, to));
  if (target === from) return items;
  const next = [...items];
  const [item] = next.splice(from, 1);
  next.splice(target, 0, item);
  return next;
}

function shuffled<T>(items: T[]): T[] {
  const next = [...items];
  for (let index = next.length - 1; index > 0; index--) {
    const swap = Math.floor(Math.random() * (index + 1));
    [next[index], next[swap]] = [next[swap], next[index]];
  }
  return next;
}

export function useCollages() {
  const { collages, isLoaded } = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  );

  const createCollage = useCallback(
    (name: string, cards: CollageCard[] = []): Collage => {
      const now = Date.now();
      const collage: Collage = {
        id: `collage-${now}-${Math.random().toString(36).slice(2, 9)}`,
        name: name.trim() || "Untitled collage",
        cards,
        settings: DEFAULT_COLLAGE_SETTINGS,
        createdAt: now,
        updatedAt: now,
      };
      setCollages([collage, ...snapshot.collages]);
      return collage;
    },
    [],
  );

  const deleteCollage = useCallback((id: string) => {
    setCollages(snapshot.collages.filter((collage) => collage.id !== id));
  }, []);

  const duplicateCollage = useCallback((id: string) => {
    const source = snapshot.collages.find((collage) => collage.id === id);
    if (!source) return null;
    const now = Date.now();
    const copy: Collage = {
      ...source,
      id: `collage-${now}-${Math.random().toString(36).slice(2, 9)}`,
      name: `${source.name} copy`,
      cards: source.cards.map((card) => ({ ...card, uid: newCardUid() })),
      createdAt: now,
      updatedAt: now,
    };
    setCollages([copy, ...snapshot.collages]);
    return copy;
  }, []);

  const renameCollage = useCallback((id: string, name: string) => {
    mutate(id, (collage) => ({ ...collage, name }));
  }, []);

  const updateSettings = useCallback(
    (id: string, settings: Partial<CollageSettings>) => {
      mutate(id, (collage) => ({
        ...collage,
        settings: { ...collage.settings, ...settings },
      }));
    },
    [],
  );

  const addCards = useCallback((id: string, cards: CollageCard[]) => {
    if (cards.length === 0) return;
    mutate(id, (collage) => ({
      ...collage,
      cards: [...collage.cards, ...cards],
    }));
  }, []);

  const removeCard = useCallback((id: string, uid: string) => {
    mutate(id, (collage) => ({
      ...collage,
      cards: collage.cards.filter((card) => card.uid !== uid),
    }));
  }, []);

  /** Takes off the newest copy of a card — the picker's "minus". */
  const removeLastCopy = useCallback((id: string, cardId: string) => {
    mutate(id, (collage) => {
      const index = collage.cards.findLastIndex((card) => card.id === cardId);
      if (index === -1) return collage;
      return {
        ...collage,
        cards: collage.cards.filter((_, position) => position !== index),
      };
    });
  }, []);

  const updateCard = useCallback(
    (id: string, uid: string, change: Partial<CollageCard>) => {
      mutate(id, (collage) => ({
        ...collage,
        cards: collage.cards.map((card) =>
          card.uid === uid ? { ...card, ...change, uid } : card,
        ),
      }));
    },
    [],
  );

  const moveCard = useCallback((id: string, uid: string, by: number) => {
    mutate(id, (collage) => {
      const from = collage.cards.findIndex((card) => card.uid === uid);
      return { ...collage, cards: move(collage.cards, from, from + by) };
    });
  }, []);

  const duplicateCard = useCallback((id: string, uid: string) => {
    mutate(id, (collage) => {
      const index = collage.cards.findIndex((card) => card.uid === uid);
      if (index === -1) return collage;
      const next = [...collage.cards];
      next.splice(index + 1, 0, { ...collage.cards[index], uid: newCardUid() });
      return { ...collage, cards: next };
    });
  }, []);

  const shuffleCards = useCallback((id: string) => {
    mutate(id, (collage) => ({ ...collage, cards: shuffled(collage.cards) }));
  }, []);

  /**
   * Hands out new sizes: mostly single cards, with a few wide ones so the
   * wall reads as masonry rather than as a grid.
   */
  const remixSizes = useCallback((id: string) => {
    mutate(id, (collage) => {
      const columns = collage.settings.columns;
      return {
        ...collage,
        cards: collage.cards.map((card) => {
          const roll = Math.random();
          const span: CollageSpan =
            columns >= 5 && roll > 0.93
              ? 3
              : columns >= 3 && roll > 0.72
                ? 2
                : 1;
          return { ...card, span };
        }),
      };
    });
  }, []);

  const clearCards = useCallback((id: string) => {
    mutate(id, (collage) => ({ ...collage, cards: [] }));
  }, []);

  const getCollage = useCallback(
    (id: string) => collages.find((collage) => collage.id === id),
    [collages],
  );

  return {
    collages,
    isLoaded,
    getCollage,
    createCollage,
    deleteCollage,
    duplicateCollage,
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
    clearCards,
  };
}
