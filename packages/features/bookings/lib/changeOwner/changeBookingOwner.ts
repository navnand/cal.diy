import { eventTypeAppMetadataOptionalSchema } from "@calcom/app-store/zod-utils";
import {
  sendReassignedEmailsAndSMS,
  sendReassignedScheduledEmailsAndSMS,
} from "@calcom/emails/email-manager";
import EventManager from "@calcom/features/bookings/lib/EventManager";
import { BookingRepository } from "@calcom/features/bookings/repositories/BookingRepository";
import { CalendarEventBuilder } from "@calcom/features/CalendarEventBuilder";
import getWebhooks from "@calcom/features/webhooks/lib/getWebhooks";
import { sendGenericWebhookPayload } from "@calcom/features/webhooks/lib/sendPayload";
import { getTranslation } from "@calcom/i18n/server";
import { WEBAPP_URL } from "@calcom/lib/constants";
import logger from "@calcom/lib/logger";
import { getTimeFormatStringFromUserTimeFormat } from "@calcom/lib/timeFormat";
import type { PrismaClient } from "@calcom/prisma";
import defaultPrisma, { userSelect } from "@calcom/prisma";
import { WebhookTriggerEvents } from "@calcom/prisma/enums";
import { credentialForCalendarServiceSelect } from "@calcom/prisma/selects/credential";
import { EventTypeMetaDataSchema } from "@calcom/prisma/zod-utils";
import type { CalendarEvent, Person } from "@calcom/types/Calendar";
import type { EventResult, PartialReference } from "@calcom/types/EventManager";
import { getAllCredentialsIncludeServiceAccountKey } from "../getAllCredentialsForUsersOnEvent/getAllCredentials";
import { refreshCredentials } from "../getAllCredentialsForUsersOnEvent/refreshCredentials";
import { getChangeOwnerProblem, getMissingMeetingApp } from "./changeOwnerChecks";
import { getTitleForNewOwner } from "./changeOwnerTitle";

const log = logger.getSubLogger({ prefix: ["changeBookingOwner"] });

export class ChangeOwnerError extends Error {
  constructor(
    public code: "NOT_FOUND" | "FORBIDDEN" | "BAD_REQUEST",
    message: string,
    public data?: Record<string, string>
  ) {
    super(message);
  }
}

type OwnerUser = NonNullable<Awaited<ReturnType<typeof loadOwner>>>;

const loadOwner = (prisma: PrismaClient, id: number) =>
  prisma.user.findUnique({
    where: { id },
    select: {
      ...userSelect,
      id: true,
      email: true,
      username: true,
      name: true,
      timeZone: true,
      timeFormat: true,
      locale: true,
      locked: true,
      credentials: { select: credentialForCalendarServiceSelect },
    },
  });

const toPerson = async (user: OwnerUser): Promise<Person> => {
  const translate = await getTranslation(user.locale ?? "en", "common");
  return {
    id: user.id,
    name: user.name || "Nameless",
    email: user.email,
    username: user.username || undefined,
    timeZone: user.timeZone,
    language: { translate, locale: user.locale ?? "en" },
    timeFormat: getTimeFormatStringFromUserTimeFormat(user.timeFormat),
  };
};

const credentialsFor = async (user: OwnerUser, metadata: unknown) =>
  refreshCredentials(
    await getAllCredentialsIncludeServiceAccountKey(user, {
      userId: user.id,
      metadata: EventTypeMetaDataSchema.parse(metadata ?? {}),
    })
  );

/** Picks the meeting link from what the new owner's calendar and video apps returned. */
export function getNewMeetingUrl({
  results,
  location,
  uid,
}: {
  results: EventResult<{ hangoutLink?: string; url?: string }>[];
  location: string | null;
  uid: string;
}): string | null {
  const hangoutLink = results.find((result) => result.type === "google_calendar")?.createdEvent?.hangoutLink;
  if (hangoutLink) return hangoutLink;
  const video = results.find((result) => result.type.endsWith("_video") && result.success);
  if (video?.type === "daily_video") return `${WEBAPP_URL}/video/${uid}`;
  if (video?.createdEvent?.url) return video.createdEvent.url;
  return location?.startsWith("http") ? location : null;
}

export type ChangeBookingOwnerInput = {
  bookingUid: string;
  newOwnerId: number;
  /** The signed-in person making the change; null for the shared-secret API. */
  actor: { id: number; isAdmin: boolean } | null;
  reason?: string | null;
  prisma?: PrismaClient;
  now?: Date;
};

/**
 * Moves a round-robin booking to another person on its event: removes the old owner's calendar
 * event and meeting, makes new ones with the new owner's accounts and name in the title, saves the booking, emails
 * both owners and sends BOOKING_REASSIGNED. Guests are not emailed.
 */
export async function changeBookingOwner({
  bookingUid,
  newOwnerId,
  actor,
  reason = null,
  prisma = defaultPrisma,
  now = new Date(),
}: ChangeBookingOwnerInput) {
  const booking = await new BookingRepository(prisma).getBookingForCalEventBuilderFromUid(bookingUid);
  if (!booking?.user || !booking.eventType) throw new ChangeOwnerError("NOT_FOUND", "booking_not_found");
  const extra = await prisma.booking.findUniqueOrThrow({
    where: { id: booking.id },
    select: {
      responses: true,
      references: {
        where: { deleted: null },
        select: {
          id: true,
          type: true,
          uid: true,
          meetingId: true,
          meetingPassword: true,
          meetingUrl: true,
          externalCalendarId: true,
          credentialId: true,
          thirdPartyRecurringEventId: true,
          delegationCredentialId: true,
        },
      },
      eventType: {
        select: {
          teamId: true,
          schedulingType: true,
          metadata: true,
          title: true,
          eventName: true,
          hosts: { select: { userId: true } },
        },
      },
    },
  });

  const newOwner = await loadOwner(prisma, newOwnerId);
  const problem = getChangeOwnerProblem({
    booking: {
      status: booking.status,
      endTime: booking.endTime,
      userId: booking.userId,
      eventType: extra.eventType && {
        teamId: extra.eventType.teamId,
        schedulingType: extra.eventType.schedulingType,
        hostUserIds: extra.eventType.hosts.map((host) => host.userId),
      },
    },
    newOwnerId,
    newOwnerLocked: !newOwner || newOwner.locked,
    actor,
    now,
  });
  if (problem) throw new ChangeOwnerError(problem.code, problem.message);
  if (!newOwner) throw new ChangeOwnerError("BAD_REQUEST", "change_owner_not_on_page");

  const oldOwner = await loadOwner(prisma, booking.user.id);
  if (!oldOwner) throw new ChangeOwnerError("NOT_FOUND", "booking_not_found");

  const eventTypeMetadata = extra.eventType?.metadata;
  const newCredentials = await credentialsFor(newOwner, eventTypeMetadata);
  const missing = getMissingMeetingApp(
    booking.location,
    newCredentials.map((credential) => credential.type)
  );
  if (missing) throw new ChangeOwnerError("BAD_REQUEST", "change_owner_needs_app", { app: missing });

  const apps = eventTypeAppMetadataOptionalSchema.parse(
    EventTypeMetaDataSchema.parse(eventTypeMetadata ?? {})?.apps
  );
  const oldEvent = (await CalendarEventBuilder.fromBooking(booking)).build();
  const oldManager = new EventManager(
    { ...oldOwner, credentials: await credentialsFor(oldOwner, eventTypeMetadata) },
    apps
  );
  await oldManager.deleteEventsAndMeetings({
    event: {
      ...oldEvent,
      destinationCalendar: booking.destinationCalendar ? [booking.destinationCalendar] : [],
    },
    bookingReferences: extra.references,
  });

  const newOrganizer = await toPerson(newOwner);
  const responses =
    extra.responses && typeof extra.responses === "object" && !Array.isArray(extra.responses)
      ? (extra.responses as Record<string, unknown>)
      : null;
  const title = extra.eventType
    ? getTitleForNewOwner({
        responses,
        eventTitle: extra.eventType.title,
        eventNameTemplate: extra.eventType.eventName,
        location: booking.location,
        startTime: booking.startTime,
        endTime: booking.endTime,
        hostName: newOwner.name,
        t: newOrganizer.language.translate,
      })
    : booking.title;
  const newEvent: CalendarEvent = {
    ...oldEvent,
    title,
    organizer: newOrganizer,
    destinationCalendar: newOwner.destinationCalendar ? [newOwner.destinationCalendar] : [],
    location: booking.location,
    videoCallData: undefined,
    iCalUID: undefined,
    hasOrganizerChanged: true,
  };
  const created = await new EventManager({ ...newOwner, credentials: newCredentials }, apps).create(newEvent);
  const referencesToCreate: PartialReference[] = [...created.referencesToCreate];
  const results = created.results as EventResult<{ hangoutLink?: string; url?: string }>[];
  const googleIndex = referencesToCreate.findIndex((reference) => reference.type === "google_calendar");
  const hangoutLink = results.find((result) => result.type === "google_calendar")?.createdEvent?.hangoutLink;
  if (booking.location === "integrations:google:meet" && hangoutLink && googleIndex >= 0) {
    referencesToCreate.push({
      type: "google_meet_video",
      meetingUrl: hangoutLink,
      uid: referencesToCreate[googleIndex].uid,
      credentialId: referencesToCreate[googleIndex].credentialId,
    });
  }
  const videoCallUrl = getNewMeetingUrl({ results, location: booking.location, uid: booking.uid });

  const oldMetadata =
    booking.metadata && typeof booking.metadata === "object" && !Array.isArray(booking.metadata)
      ? booking.metadata
      : {};
  await prisma.booking.update({
    where: { id: booking.id },
    data: {
      userId: newOwner.id,
      userPrimaryEmail: newOwner.email,
      title,
      destinationCalendarId: newOwner.destinationCalendar?.id ?? null,
      reassignById: actor?.id ?? null,
      reassignReason: reason,
      iCalUID: newEvent.iCalUID || booking.iCalUID,
      metadata: { ...oldMetadata, videoCallUrl: videoCallUrl ?? undefined },
      references: {
        updateMany: { where: { deleted: null }, data: { deleted: true } },
        createMany: { data: referencesToCreate },
      },
    },
  });

  const shownEvent: CalendarEvent = {
    ...newEvent,
    videoCallData: videoCallUrl ? { type: "", id: "", password: "", url: videoCallUrl } : undefined,
  };
  const oldPerson = await toPerson(oldOwner);
  const byUser = actor
    ? (await prisma.user.findUnique({ where: { id: actor.id }, select: { name: true } }))?.name
    : null;
  await Promise.allSettled([
    sendReassignedScheduledEmailsAndSMS({
      calEvent: shownEvent,
      members: [newOrganizer],
      reassigned: {
        name: oldOwner.name,
        email: oldOwner.email,
        reason: reason ?? undefined,
        byUser: byUser ?? undefined,
      },
    }),
    sendReassignedEmailsAndSMS({
      calEvent: { ...oldEvent, organizer: oldPerson },
      members: [oldPerson],
      reassignedTo: { name: newOwner.name, email: newOwner.email },
    }),
  ]);

  const payload = {
    uid: booking.uid,
    bookingId: booking.id,
    eventTypeId: booking.eventTypeId,
    title,
    startTime: booking.startTime.toISOString(),
    endTime: booking.endTime.toISOString(),
    location: booking.location,
    organizer: { id: newOwner.id, name: newOwner.name, email: newOwner.email, timeZone: newOwner.timeZone },
    previousOrganizer: { id: oldOwner.id, name: oldOwner.name, email: oldOwner.email },
    attendees: booking.attendees.map((attendee) => ({
      name: attendee.name,
      email: attendee.email,
      timeZone: attendee.timeZone,
    })),
    metadata: { videoCallUrl },
    reassignedById: actor?.id ?? null,
    reason,
  };
  const webhooks = await getWebhooks({
    userId: newOwner.id,
    eventTypeId: booking.eventTypeId,
    triggerEvent: WebhookTriggerEvents.BOOKING_REASSIGNED,
  });
  await Promise.allSettled(
    webhooks.map((webhook) =>
      sendGenericWebhookPayload({
        secretKey: webhook.secret,
        triggerEvent: WebhookTriggerEvents.BOOKING_REASSIGNED,
        createdAt: new Date().toISOString(),
        webhook,
        data: payload,
      }).catch((error) => log.error(`Webhook to ${webhook.subscriberUrl} failed`, error))
    )
  );

  return { uid: booking.uid, previousOwnerId: oldOwner.id, ownerId: newOwner.id, videoCallUrl };
}
