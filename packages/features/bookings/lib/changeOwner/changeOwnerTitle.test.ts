import type { TFunction } from "i18next";
import { describe, expect, it } from "vitest";
import { getTitleForNewOwner } from "./changeOwnerTitle";

const t = ((key: string, values: Record<string, string>) =>
  key === "event_between_users"
    ? `${values.eventName} between ${values.host} and ${values.attendeeName}`
    : key) as unknown as TFunction;

const base = {
  responses: { name: "Dana Lee", email: "dana@example.com" },
  eventTitle: "Product demo",
  eventNameTemplate: null,
  location: "integrations:daily",
  startTime: new Date("2026-12-08T20:30:00Z"),
  endTime: new Date("2026-12-08T21:00:00Z"),
  hostName: "Sam Jones",
  t,
};

describe("getTitleForNewOwner", () => {
  it("names the new host in the default title", () => {
    expect(getTitleForNewOwner(base)).toBe("Product demo between Sam Jones and Dana Lee");
  });

  it("follows the event's own title template", () => {
    expect(
      getTitleForNewOwner({ ...base, eventNameTemplate: "{Event type title} with {HOST} ({Event duration})" })
    ).toBe("Product demo with Sam Jones (30 mins)");
  });

  it("reads a first and last name answer", () => {
    expect(
      getTitleForNewOwner({ ...base, responses: { name: { firstName: "Dana", lastName: "Lee" } } })
    ).toBe("Product demo between Sam Jones and Dana Lee");
  });
});
