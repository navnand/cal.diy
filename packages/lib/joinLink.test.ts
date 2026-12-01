import { describe, expect, it } from "vitest";
import { getJoinLink, getJoinTarget, toShownMeetingUrl } from "./joinLink";

const base = "https://l.example.com/j";
const webappUrl = "https://book.example.com";
const page = "https://book.example.com/booking/abc";
const start = new Date("2026-12-08T17:00:00Z");
const end = new Date("2026-12-08T17:30:00Z");
const zoom = "https://example.zoom.us/j/123";

const target = (overrides: Partial<Parameters<typeof getJoinTarget>[0]> = {}) =>
  getJoinTarget({
    now: new Date("2026-12-08T16:50:00Z"),
    status: "ACCEPTED",
    startTime: start,
    endTime: end,
    videoCallUrl: zoom,
    location: "integrations:zoom",
    bookingPageUrl: page,
    joinLinkBase: base,
    ...overrides,
  });

describe("getJoinLink", () => {
  it("joins the base and the uid", () => {
    expect(getJoinLink(`${base}/`, "abc")).toBe(`${base}/abc`);
  });
  it("is null without a base or uid", () => {
    expect(getJoinLink("", "abc")).toBeNull();
    expect(getJoinLink(undefined, "abc")).toBeNull();
    expect(getJoinLink(base, null)).toBeNull();
  });
});

describe("toShownMeetingUrl", () => {
  it("shows the join link in place of a meeting link", () => {
    expect(toShownMeetingUrl({ meetingUrl: zoom, uid: "abc", joinLinkBase: base, webappUrl })).toBe(
      `${base}/abc`
    );
  });
  it("keeps the meeting link when no base is set", () => {
    expect(toShownMeetingUrl({ meetingUrl: zoom, uid: "abc", joinLinkBase: "", webappUrl })).toBe(zoom);
  });
  it("keeps the app's own video page and non-web locations", () => {
    const video = `${webappUrl}/video/abc`;
    expect(toShownMeetingUrl({ meetingUrl: video, uid: "abc", joinLinkBase: base, webappUrl })).toBe(video);
    expect(toShownMeetingUrl({ meetingUrl: "", uid: "abc", joinLinkBase: base, webappUrl })).toBe("");
  });
});

describe("getJoinTarget", () => {
  it("opens the meeting from 15 minutes before the start", () => {
    expect(target()).toBe(zoom);
    expect(target({ now: new Date("2026-12-08T16:45:00Z") })).toBe(zoom);
  });
  it("sends people to the booking page when it is too early or long over", () => {
    expect(target({ now: new Date("2026-12-08T16:44:59Z") })).toBe(page);
    expect(target({ now: new Date("2026-12-08T18:30:01Z") })).toBe(page);
  });
  it("sends people to the booking page when the booking is not accepted", () => {
    expect(target({ status: "CANCELLED" })).toBe(page);
    expect(target({ status: "PENDING" })).toBe(page);
  });
  it("falls back to a web address in the location", () => {
    expect(target({ videoCallUrl: undefined, location: "https://meet.example.com/x" })).toBe(
      "https://meet.example.com/x"
    );
  });
  it("never sends a join link to itself", () => {
    expect(target({ videoCallUrl: `${base}/abc` })).toBe(page);
    expect(target({ videoCallUrl: undefined, location: "Main office" })).toBe(page);
  });
});
