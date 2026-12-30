// Tracks whether a wall screen still reaches the server. Kept free of React and
// SWR: SWR stops retrying while it believes the browser is offline, and it
// starts a new retry chain for every failed request, so neither suits a screen
// that runs for weeks.

export const RETRY_MS = 30_000;
export const LOST_CONTACT_MS = 2 * 60 * 1000;

interface ContactCallbacks {
  /** Ask the server again; the outcome comes back through reached() or failed(). */
  retry: () => void;
  /**
   * Contact has been gone for LOST_CONTACT_MS. Repeated on every later failure,
   * so a label that depends on today's date follows midnight.
   */
  onLost: (since: Date) => void;
  /** First answer after one or more failures, however short the outage was. */
  onRestored: () => void;
}

export function createContactMonitor({ retry, onLost, onRestored }: ContactCallbacks) {
  let running = false;
  let lastContact = 0;
  let failingSince = 0;
  let timer: ReturnType<typeof setInterval> | undefined;

  const clear = () => {
    clearInterval(timer);
    timer = undefined;
  };

  return {
    /** Counts as contact: the server just rendered the page. Returns stop(). */
    start() {
      running = true;
      lastContact = Date.now();
      return () => {
        running = false;
        clear();
      };
    },
    reached() {
      if (!running) return;
      lastContact = Date.now();
      if (timer === undefined) return;
      clear();
      onRestored();
    },
    failed() {
      // A request can still fail after unmount; it must not start a timer.
      if (!running) return;
      if (timer === undefined) {
        failingSince = Date.now();
        timer = setInterval(retry, RETRY_MS);
      } else if (Date.now() - failingSince >= LOST_CONTACT_MS) {
        onLost(new Date(lastContact));
      }
    },
  };
}
