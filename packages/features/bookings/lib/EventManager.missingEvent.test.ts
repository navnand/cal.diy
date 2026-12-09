import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@calcom/features/watchlist/lib/utils/normalization", () => ({
  normalizeEmail: vi.fn(),
  extractDomainFromEmail: vi.fn(),
  normalizeDomain: vi.fn(),
}));
vi.mock("@calcom/features/watchlist/lib/service/GlobalBlockingService", () => ({
  GlobalBlockingService: vi.fn(),
}));
vi.mock("@calcom/features/watchlist/lib/freeEmailDomainCheck/checkIfFreeEmailDomain", () => ({
  checkIfFreeEmailDomain: vi.fn(),
}));
vi.mock("@calcom/features/watchlist/operations/check-if-users-are-blocked.controller", () => ({
  checkIfUsersAreBlocked: vi.fn(),
}));
vi.mock("@calcom/features/watchlist/lib/telemetry", () => ({
  sentrySpan: vi.fn(),
}));
vi.mock("@calcom/lib/i18n", () => ({
  locales: ["en"],
  localeOptions: [{ value: "en", label: "English" }],
  defaultLocaleOption: { value: "en", label: "English" },
}));
vi.mock("@calcom/prisma", async () => ({
  prisma: (await import("@calcom/prisma/__mocks__/prisma")).prisma,
}));
vi.mock("@calcom/features/credentials/repositories/CredentialRepository", () => ({
  CredentialRepository: { findCredentialForCalendarServiceById: vi.fn() },
}));
vi.mock("@calcom/app-store/delegationCredential", () => ({
  enrichHostsWithDelegationCredentials: vi.fn(),
  getUsersCredentialsIncludeServiceAccountKey: vi.fn(),
  getCredentialForSelectedCalendar: vi.fn(),
}));
vi.mock("@calcom/features/calendars/lib/CalendarManager", () => ({
  createEvent: vi.fn(),
  updateEvent: vi.fn(),
  deleteEvent: vi.fn(),
}));

import { createEvent, updateEvent } from "@calcom/features/calendars/lib/CalendarManager";
import type { CalendarEvent } from "@calcom/types/Calendar";
import type { CredentialForCalendarService } from "@calcom/types/Credential";
import EventManager, { withCreatedCalendarEventIds } from "./EventManager";

const mockedCreateEvent = vi.mocked(createEvent);
const mockedUpdateEvent = vi.mocked(updateEvent);

const credential: CredentialForCalendarService = {
  id: 3,
  type: "google_calendar",
  key: {},
  userId: 2,
  user: { email: "host@example.com" },
  teamId: null,
  appId: "google-calendar",
  invalid: false,
  delegatedTo: null,
  delegationCredentialId: null,
};

const event = { uid: "new-booking-uid", title: "Demo" } as unknown as CalendarEvent;

const reference = (uid: string) => ({
  type: "google_calendar",
  uid,
  externalCalendarId: "host@example.com",
  credentialId: 3,
});

const result = (fields: Record<string, unknown>) => ({
  appName: "Google Calendar",
  type: "google_calendar",
  success: true,
  uid: "new-booking-uid",
  originalEvent: event,
  ...fields,
});

beforeEach(() => {
  vi.clearAllMocks();
});

describe("EventManager reschedule when a calendar reference has no event id", () => {
  let eventManager: EventManager;

  beforeEach(() => {
    eventManager = new EventManager({ credentials: [credential], destinationCalendar: null });
  });

  it("creates the event instead of updating it", async () => {
    mockedCreateEvent.mockResolvedValue(result({ createdEvent: { id: "google-event-id" } }) as any);

    const results = await (eventManager as any).updateAllCalendarEvents(
      event,
      {
        id: 8,
        references: [reference("")],
      },
      undefined,
      { createMissing: true }
    );

    expect(mockedUpdateEvent).not.toHaveBeenCalled();
    expect(mockedCreateEvent).toHaveBeenCalledWith(
      expect.objectContaining({ id: 3 }),
      event,
      "host@example.com"
    );
    expect(results[0].createdEvent.id).toBe("google-event-id");
  });

  it("updates the event when the reference has an event id", async () => {
    mockedUpdateEvent.mockResolvedValue(result({ updatedEvent: { id: "google-event-id" } }) as any);

    await (eventManager as any).updateAllCalendarEvents(event, {
      id: 8,
      references: [reference("google-event-id")],
    });

    expect(mockedCreateEvent).not.toHaveBeenCalled();
    expect(mockedUpdateEvent).toHaveBeenCalledWith(
      expect.objectContaining({ id: 3 }),
      event,
      "google-event-id",
      "host@example.com"
    );
  });

  it("skips an empty reference when another reference for the same calendar has an event id", async () => {
    mockedUpdateEvent.mockResolvedValue(result({ updatedEvent: { id: "google-event-id" } }) as any);

    const results = await (eventManager as any).updateAllCalendarEvents(
      event,
      {
        id: 8,
        references: [reference(""), reference("google-event-id")],
      },
      undefined,
      { createMissing: true }
    );

    expect(mockedCreateEvent).not.toHaveBeenCalled();
    expect(mockedUpdateEvent).toHaveBeenCalledTimes(1);
    expect(results).toHaveLength(1);
  });
});

describe("EventManager calendar updates outside a reschedule", () => {
  it("does not create an event for a reference without an event id", async () => {
    const eventManager = new EventManager({ credentials: [credential], destinationCalendar: null });
    mockedUpdateEvent.mockResolvedValue(result({ success: false }) as any);

    await (eventManager as any).updateAllCalendarEvents(event, { id: 8, references: [reference("")] });

    expect(mockedCreateEvent).not.toHaveBeenCalled();
    expect(mockedUpdateEvent).toHaveBeenCalledTimes(1);
  });
});

describe("withCreatedCalendarEventIds", () => {
  it("fills an empty calendar event id with the created event's id", () => {
    const references = [reference(""), { type: "google_meet_video", uid: "", credentialId: 4 }];
    const created = [result({ createdEvent: { id: "google-event-id" }, credentialId: 3 })];

    const updated = withCreatedCalendarEventIds(references, created as any);

    expect(updated[0]).toEqual({ ...reference(""), uid: "google-event-id" });
    expect(updated[1]).toBe(references[1]);
  });

  it("keeps references that already have an event id or have no created event", () => {
    const references = [reference("existing-id"), { ...reference(""), credentialId: 9 }];
    const created = [result({ createdEvent: { id: "google-event-id" }, credentialId: 3 })];

    const updated = withCreatedCalendarEventIds(references, created as any);

    expect(updated).toEqual(references);
  });
});
