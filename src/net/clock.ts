// Clock calibration via same-origin HTTP Date header.
// Nostr signaling (used by Trystero) rejects or misses peer announcements when a
// device's wall clock is skewed by more than ~60 seconds from UTC.

const realDateNow = Date.now.bind(Date);

let syncPromise: Promise<number> | null = null;
let appliedOffsetMs = 0;
let detectedSkewMs = 0;
let clockPatched = false;

const PATCH_THRESHOLD_MS = 5000;
const MIN_VALID_EPOCH_MS = 1700000000000; // Nov 2023

export function getRealDateNow(): number {
  return realDateNow();
}

export function getDetectedClockSkewMs(): number {
  return detectedSkewMs;
}

export function wasClockPatched(): boolean {
  return clockPatched;
}

/**
 * Probes the page's own origin with a HEAD request to read the server's UTC Date header.
 * If the local device clock is skewed by more than 5 seconds, patches Date.now() so
 * Trystero's Nostr event timestamps and subscription windows align with real UTC.
 */
export function syncClock(timeoutMs = 2500): Promise<number> {
  if (syncPromise) return syncPromise;

  syncPromise = (async () => {
    if (typeof window === 'undefined' || typeof fetch !== 'function') {
      return 0;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);

    try {
      const baseUrl = window.location.href.split('#')[0].split('?')[0];
      const probeUrl = `${baseUrl}?_clk=${realDateNow()}`;

      const t0 = realDateNow();
      const res = await fetch(probeUrl, {
        method: 'HEAD',
        cache: 'no-store',
        signal: controller.signal,
      });
      const t1 = realDateNow();

      const rtt = t1 - t0;
      const dateHeader = res.headers.get('date');
      if (!dateHeader || rtt > 4000) {
        return appliedOffsetMs;
      }

      const headerMs = Date.parse(dateHeader);
      if (!Number.isFinite(headerMs) || headerMs < MIN_VALID_EPOCH_MS) {
        return appliedOffsetMs;
      }

      // HTTP Date header has 1-second granularity; +500ms estimates the midpoint of that second.
      const serverMidMs = headerMs + 500;
      const localMidMs = (t0 + t1) / 2;
      const offset = Math.round(serverMidMs - localMidMs);
      detectedSkewMs = offset;

      if (Math.abs(offset) > PATCH_THRESHOLD_MS) {
        appliedOffsetMs = offset;
        clockPatched = true;
        Date.now = () => realDateNow() + appliedOffsetMs;
      }

      return appliedOffsetMs;
    } catch {
      // Allow a future join attempt to retry calibration if this timed out or was offline.
      syncPromise = null;
      return appliedOffsetMs;
    } finally {
      window.clearTimeout(timer);
    }
  })();

  return syncPromise;
}
