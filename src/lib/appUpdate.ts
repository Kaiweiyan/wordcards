// Registers the service worker and remembers whether a new version is waiting (spec: 安裝與更新).

import { useSyncExternalStore } from 'react';
import { registerSW } from 'virtual:pwa-register';

let updateReady = false;
let activate: ((reload?: boolean) => Promise<void>) | undefined;
const listeners = new Set<() => void>();

export function initAppUpdate(): void {
  activate = registerSW({
    onNeedRefresh() {
      updateReady = true;
      listeners.forEach((l) => l());
    },
    onRegisteredSW(_url, registration) {
      if (!registration) return;
      // An installed app can stay open for days, so also look when it comes back to the front.
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') registration.update().catch(() => {});
      });
    },
  });
}

/** True once a new version is downloaded and waiting. */
export function useUpdateReady(): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => updateReady,
  );
}

/** Switch to the new version; the page reloads. */
export async function applyUpdate(): Promise<void> {
  await activate?.(true);
}
