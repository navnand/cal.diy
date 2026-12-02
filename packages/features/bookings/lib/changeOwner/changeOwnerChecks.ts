import { SchedulingType } from "@calcom/prisma/enums";

export type ChangeOwnerProblem = {
  code: "FORBIDDEN" | "BAD_REQUEST";
  message: string;
};

export type ChangeOwnerBooking = {
  status: string;
  endTime: Date;
  userId: number | null;
  eventType: { teamId: number | null; schedulingType: SchedulingType | null; hostUserIds: number[] } | null;
};

/**
 * Checks whether a booking can move to a new owner.
 * `actor` is the signed-in person; null when the call comes through the shared-secret API.
 */
export function getChangeOwnerProblem({
  booking,
  newOwnerId,
  newOwnerLocked,
  actor,
  now,
}: {
  booking: ChangeOwnerBooking;
  newOwnerId: number;
  newOwnerLocked: boolean;
  actor: { id: number; isAdmin: boolean } | null;
  now: Date;
}): ChangeOwnerProblem | null {
  const eventType = booking.eventType;
  if (!eventType || eventType.teamId || eventType.schedulingType !== SchedulingType.ROUND_ROBIN) {
    return { code: "BAD_REQUEST", message: "change_owner_shared_pages_only" };
  }
  if (actor && !actor.isAdmin && !eventType.hostUserIds.includes(actor.id)) {
    return { code: "FORBIDDEN", message: "change_owner_not_allowed" };
  }
  if (booking.status !== "ACCEPTED") return { code: "BAD_REQUEST", message: "change_owner_not_accepted" };
  if (booking.endTime.getTime() < now.getTime()) return { code: "BAD_REQUEST", message: "change_owner_past" };
  if (booking.userId === newOwnerId) return { code: "BAD_REQUEST", message: "change_owner_already_owner" };
  if (!eventType.hostUserIds.includes(newOwnerId) || newOwnerLocked) {
    return { code: "BAD_REQUEST", message: "change_owner_not_on_page" };
  }
  return null;
}

const MEETING_APP_FOR_LOCATION: Record<string, string> = {
  "integrations:zoom": "zoom_video",
  "integrations:google:meet": "google_calendar",
  "integrations:office365_video": "office365_video",
};

/** Returns the credential type a location needs that the new owner lacks, or null. */
export function getMissingMeetingApp(location: string | null, credentialTypes: string[]): string | null {
  const needed = location ? MEETING_APP_FOR_LOCATION[location] : undefined;
  if (!needed || credentialTypes.includes(needed)) return null;
  return needed;
}
