import { getEventName } from "@calcom/features/eventtypes/lib/eventNaming";
import { getFullName } from "@calcom/features/form-builder/utils";
import type { TFunction } from "i18next";

/** Builds a booking's title again with the new owner as host, using the event's title template. */
export function getTitleForNewOwner({
  responses,
  eventTitle,
  eventNameTemplate,
  location,
  startTime,
  endTime,
  hostName,
  t,
}: {
  responses: Record<string, unknown> | null;
  eventTitle: string;
  eventNameTemplate: string | null;
  location: string | null;
  startTime: Date;
  endTime: Date;
  hostName: string | null;
  t: TFunction;
}): string {
  const name = responses?.name as string | { firstName: string; lastName?: string } | undefined;
  return getEventName({
    attendeeName: getFullName(name) || "Nameless",
    eventType: eventTitle,
    eventName: eventNameTemplate,
    host: hostName || "Nameless",
    location,
    eventDuration: Math.round((endTime.getTime() - startTime.getTime()) / 60000),
    bookingFields: { ...(responses ?? {}) } as Parameters<typeof getEventName>[0]["bookingFields"],
    t,
  });
}
