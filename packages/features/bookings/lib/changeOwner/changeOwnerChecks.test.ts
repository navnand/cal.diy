import { SchedulingType } from "@calcom/prisma/enums";
import { describe, expect, it } from "vitest";
import type { ChangeOwnerBooking } from "./changeOwnerChecks";
import { getChangeOwnerProblem, getMissingMeetingApp } from "./changeOwnerChecks";

const now = new Date("2026-12-08T12:00:00Z");
const booking: ChangeOwnerBooking = {
  status: "ACCEPTED",
  endTime: new Date("2026-12-09T17:30:00Z"),
  userId: 1,
  eventType: { teamId: null, schedulingType: SchedulingType.ROUND_ROBIN, hostUserIds: [1, 2, 3] },
};

const check = (overrides: Partial<Parameters<typeof getChangeOwnerProblem>[0]> = {}) =>
  getChangeOwnerProblem({
    booking,
    newOwnerId: 2,
    newOwnerLocked: false,
    actor: { id: 2, isAdmin: false },
    now,
    ...overrides,
  });

describe("getChangeOwnerProblem", () => {
  it("lets someone on the page take a booking", () => {
    expect(check()).toBeNull();
  });

  it("lets an admin or the shared-secret API move it", () => {
    expect(check({ actor: { id: 9, isAdmin: true } })).toBeNull();
    expect(check({ actor: null })).toBeNull();
  });

  it("refuses people who are not on the page", () => {
    expect(check({ actor: { id: 9, isAdmin: false } })).toEqual({
      code: "FORBIDDEN",
      message: "change_owner_not_allowed",
    });
  });

  it("only works for round-robin personal events", () => {
    for (const eventType of [
      null,
      { teamId: 5, schedulingType: SchedulingType.ROUND_ROBIN, hostUserIds: [1, 2] },
      { teamId: null, schedulingType: SchedulingType.COLLECTIVE, hostUserIds: [1, 2] },
      { teamId: null, schedulingType: null, hostUserIds: [] },
    ]) {
      expect(check({ booking: { ...booking, eventType } })?.message).toBe("change_owner_shared_pages_only");
    }
  });

  it("refuses bookings that are not accepted or already over", () => {
    expect(check({ booking: { ...booking, status: "CANCELLED" } })?.message).toBe(
      "change_owner_not_accepted"
    );
    expect(check({ booking: { ...booking, endTime: new Date("2026-12-08T11:00:00Z") } })?.message).toBe(
      "change_owner_past"
    );
  });

  it("refuses the current owner, people not on the page and locked people", () => {
    expect(check({ newOwnerId: 1 })?.message).toBe("change_owner_already_owner");
    expect(check({ newOwnerId: 7 })?.message).toBe("change_owner_not_on_page");
    expect(check({ newOwnerLocked: true })?.message).toBe("change_owner_not_on_page");
  });
});

describe("getMissingMeetingApp", () => {
  it("names the app a meeting needs when the new owner lacks it", () => {
    expect(getMissingMeetingApp("integrations:zoom", ["google_calendar"])).toBe("zoom_video");
    expect(getMissingMeetingApp("integrations:google:meet", ["zoom_video"])).toBe("google_calendar");
  });

  it("is null when the app is connected or the location needs none", () => {
    expect(getMissingMeetingApp("integrations:zoom", ["zoom_video"])).toBeNull();
    expect(getMissingMeetingApp("https://example.com/room", [])).toBeNull();
    expect(getMissingMeetingApp(null, [])).toBeNull();
  });
});
