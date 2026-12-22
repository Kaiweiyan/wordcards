// The decks ticked for the next quiz. Kept while moving between languages, so they can be mixed.

import { useSyncExternalStore } from 'react';

let picked: ReadonlySet<string> = new Set();
const listeners = new Set<() => void>();

export const usePicked = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => picked,
  );

export function setPicked(deckIds: string[], on: boolean): void {
  const next = new Set(picked);
  for (const id of deckIds) {
    if (on) next.add(id);
    else next.delete(id);
  }
  picked = next;
  listeners.forEach((l) => l());
}

export function clearPicked(): void {
  setPicked([...picked], false);
}
