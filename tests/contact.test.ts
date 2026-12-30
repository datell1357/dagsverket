import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createContactMonitor, LOST_CONTACT_MS, RETRY_MS } from "../lib/contact";

const START = new Date("2026-03-10T13:05:00Z");

function setup() {
  let serverUp = true;
  const retry = vi.fn(() => (serverUp ? monitor.reached() : monitor.failed()));
  const onLost = vi.fn();
  const onRestored = vi.fn();
  const monitor = createContactMonitor({ retry, onLost, onRestored });
  const stop = monitor.start();
  return { monitor, stop, retry, onLost, onRestored, setServer: (up: boolean) => (serverUp = up) };
}

describe("createContactMonitor", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(START);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("keeps retrying every 30 s for as long as contact is lost", () => {
    const { monitor, retry, setServer } = setup();
    setServer(false);
    monitor.failed();
    vi.advanceTimersByTime(24 * 60 * 60 * 1000);
    expect(retry).toHaveBeenCalledTimes((24 * 60 * 60 * 1000) / RETRY_MS);
    expect(vi.getTimerCount()).toBe(1);
  });

  it("does not add timers when other triggers fail too", () => {
    const { monitor, retry, setServer } = setup();
    setServer(false);
    for (let i = 0; i < 10; i++) monitor.failed();
    expect(vi.getTimerCount()).toBe(1);
    vi.advanceTimersByTime(RETRY_MS);
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it("reports lost contact after two minutes, with the last contact time", () => {
    const { monitor, onLost, setServer } = setup();
    vi.advanceTimersByTime(60_000);
    monitor.reached();
    const lastContact = new Date();
    vi.advanceTimersByTime(60_000);
    setServer(false);
    monitor.failed();
    vi.advanceTimersByTime(LOST_CONTACT_MS - 1);
    expect(onLost).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onLost).toHaveBeenCalledExactlyOnceWith(lastContact);
  });

  it("repeats the report with the same time so the label can follow midnight", () => {
    const { monitor, onLost, setServer } = setup();
    setServer(false);
    monitor.failed();
    vi.advanceTimersByTime(LOST_CONTACT_MS + 2 * RETRY_MS);
    expect(onLost.mock.calls).toEqual([[START], [START], [START]]);
  });

  it("raises no alarm for a short outage, but still reports the recovery", () => {
    const { monitor, retry, onLost, onRestored, setServer } = setup();
    setServer(false);
    monitor.failed();
    vi.advanceTimersByTime(LOST_CONTACT_MS - RETRY_MS);
    setServer(true);
    vi.advanceTimersByTime(60 * 60 * 1000);
    expect(onLost).not.toHaveBeenCalled();
    expect(onRestored).toHaveBeenCalledTimes(1);
    expect(retry).toHaveBeenCalledTimes(LOST_CONTACT_MS / RETRY_MS);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("starts the two minutes over for each outage", () => {
    const { monitor, onLost } = setup();
    monitor.failed();
    vi.advanceTimersByTime(LOST_CONTACT_MS / 2);
    monitor.reached();
    monitor.failed();
    vi.advanceTimersByTime(LOST_CONTACT_MS / 2);
    monitor.failed();
    expect(onLost).not.toHaveBeenCalled();
  });

  it("reports no recovery while everything works", () => {
    const { monitor, onRestored } = setup();
    monitor.reached();
    monitor.reached();
    expect(onRestored).not.toHaveBeenCalled();
  });

  it("leaves no timer behind once stopped, even if a request fails afterwards", () => {
    const { monitor, stop } = setup();
    monitor.failed();
    stop();
    expect(vi.getTimerCount()).toBe(0);
    monitor.failed();
    expect(vi.getTimerCount()).toBe(0);
  });
});
