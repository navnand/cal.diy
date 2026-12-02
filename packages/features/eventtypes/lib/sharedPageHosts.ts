import { SchedulingType } from "@calcom/prisma/enums";

export type SharedPageHostsProblem = {
  code: "FORBIDDEN" | "BAD_REQUEST";
  message: string;
};

/**
 * Checks a new list of people for a personal (non-team) event type.
 * Returns the first problem found, or null when the list can be saved.
 */
export function getSharedPageHostsProblem({
  isAdmin,
  ownerId,
  hostUserIds,
  schedulingType,
}: {
  isAdmin: boolean;
  ownerId: number | null;
  hostUserIds: number[];
  schedulingType: SchedulingType | null | undefined;
}): SharedPageHostsProblem | null {
  if (new Set(hostUserIds).size !== hostUserIds.length) {
    return { code: "BAD_REQUEST", message: "shared_page_duplicate_people" };
  }
  if (!hostUserIds.length) return null;

  const onlyOwner = hostUserIds.length === 1 && hostUserIds[0] === ownerId;
  if (!onlyOwner && !isAdmin) {
    return { code: "FORBIDDEN", message: "shared_page_admins_only" };
  }
  if (schedulingType !== SchedulingType.ROUND_ROBIN && schedulingType !== SchedulingType.COLLECTIVE) {
    return { code: "BAD_REQUEST", message: "shared_page_needs_anyone_or_everyone" };
  }
  return null;
}

/**
 * Returns the people on a page with its owner first, keeping the rest in order.
 */
export function ownerFirst<T extends { id: number }>(users: T[], ownerId: number | null): T[] {
  const owner = users.find((user) => user.id === ownerId);
  return owner ? [owner, ...users.filter((user) => user !== owner)] : users;
}
