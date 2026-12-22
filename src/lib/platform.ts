interface Env {
  userAgent: string;
  platform: string;
  maxTouchPoints: number;
}

/** iPhone, iPod, or iPad (iPadOS reports itself as a Mac, but has a touch screen). */
export const isIOS = (env: Env = navigator) =>
  /iPhone|iPad|iPod/.test(env.userAgent) || (env.platform === 'MacIntel' && env.maxTouchPoints > 1);

/** Running as an installed app rather than in a browser tab. */
export function isStandalone(): boolean {
  const nav = navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia?.('(display-mode: standalone)').matches === true || nav.standalone === true
  );
}
