import { SchedulingType } from "@calcom/prisma/enums";
import { describe, expect, it } from "vitest";
import { getSharedPageHostsProblem } from "./sharedPageHosts";

describe("getSharedPageHostsProblem", () => {
  it("allows an empty list for anyone", () => {
    expect(
      getSharedPageHostsProblem({ isAdmin: false, ownerId: 1, hostUserIds: [], schedulingType: null })
    ).toBeNull();
  });

  it("allows the owner alone without admin rights", () => {
    expect(
      getSharedPageHostsProblem({
        isAdmin: false,
        ownerId: 1,
        hostUserIds: [1],
        schedulingType: SchedulingType.ROUND_ROBIN,
      })
    ).toBeNull();
  });

  it("refuses other people when the caller is not an admin", () => {
    expect(
      getSharedPageHostsProblem({
        isAdmin: false,
        ownerId: 1,
        hostUserIds: [1, 2],
        schedulingType: SchedulingType.ROUND_ROBIN,
      })
    ).toEqual({ code: "FORBIDDEN", message: "shared_page_admins_only" });
  });

  it("allows other people for an admin", () => {
    for (const schedulingType of [SchedulingType.ROUND_ROBIN, SchedulingType.COLLECTIVE]) {
      expect(
        getSharedPageHostsProblem({ isAdmin: true, ownerId: 1, hostUserIds: [1, 2, 3], schedulingType })
      ).toBeNull();
    }
  });

  it("needs round robin or collective when there are people", () => {
    for (const schedulingType of [null, undefined, SchedulingType.MANAGED]) {
      expect(
        getSharedPageHostsProblem({ isAdmin: true, ownerId: 1, hostUserIds: [1, 2], schedulingType })
      ).toEqual({ code: "BAD_REQUEST", message: "shared_page_needs_anyone_or_everyone" });
    }
  });

  it("refuses the same person twice", () => {
    expect(
      getSharedPageHostsProblem({
        isAdmin: true,
        ownerId: 1,
        hostUserIds: [2, 2],
        schedulingType: SchedulingType.ROUND_ROBIN,
      })
    ).toEqual({ code: "BAD_REQUEST", message: "shared_page_duplicate_people" });
  });
});
