import { useCallback, useRef, useState } from 'react';

/** Runs one async action at a time and keeps its error message for the screen. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const running = useRef(false);

  const run = useCallback(
    async (action: () => Promise<unknown>, message = '無法儲存，請再試一次') => {
      if (running.current) return;
      running.current = true;
      setBusy(true);
      try {
        await action();
        setError(undefined);
      } catch (e) {
        console.error(message, e);
        setError(message);
      } finally {
        running.current = false;
        setBusy(false);
      }
    },
    [],
  );

  return { run, busy, error };
}
