import { describe, expect, it } from "vitest";
import { sinceFormat } from "../lib/format";

describe("sinceFormat", () => {
  const since = new Date("2026-03-10T13:05:00Z"); // 14:05 in Stockholm
  const show = (now: string) =>
    new Intl.DateTimeFormat("sv", {
      timeZone: "Europe/Stockholm",
      ...sinceFormat(since, new Date(now)),
    }).format(since);

  it("shows only the time on the same day", () => {
    expect(show("2026-03-10T22:59:00Z")).toBe("14:05");
  });

  it("adds the day from local midnight on", () => {
    expect(show("2026-03-10T23:01:00Z")).toMatch(/^tisdag 10 mars.*14:05$/);
  });

  it("adds the day when the time of day is the same a week later", () => {
    expect(show("2026-03-17T13:05:00Z")).toMatch(/^tisdag 10 mars.*14:05$/);
  });
});
