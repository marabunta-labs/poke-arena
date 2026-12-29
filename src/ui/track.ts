/** Sends an event to the analytics, which only exist once the visitor accepts (public/consent-ga.js). */
export function track(event: string, props: Record<string, unknown> = {}) {
  const w = window as unknown as { gtag?: (...args: unknown[]) => void; phTrack?: (e: string, p: object) => void };
  w.gtag?.('event', event, props);
  w.phTrack?.(event, props);
}
