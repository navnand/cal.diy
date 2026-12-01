/** How long before the start the join link opens the meeting. */
export const JOIN_OPENS_BEFORE_MS = 15 * 60 * 1000;
/** How long after the end the join link still opens the meeting. */
export const JOIN_CLOSES_AFTER_MS = 60 * 60 * 1000;

const isHttpUrl = (value: unknown): value is string =>
  typeof value === "string" && /^https?:\/\//i.test(value);

/** Returns `<base>/<uid>`, or null when no join-link base is set. */
export function getJoinLink(base: string | undefined | null, uid: string | null | undefined): string | null {
  const trimmed = (base ?? "").trim().replace(/\/+$/, "");
  if (!trimmed || !uid) return null;
  return `${trimmed}/${encodeURIComponent(uid)}`;
}

/**
 * Returns the link to show guests in place of a meeting link: the join link for the booking
 * when a base is set and the meeting link is a web address outside the app, else the meeting link.
 */
export function toShownMeetingUrl({
  meetingUrl,
  uid,
  joinLinkBase,
  webappUrl,
}: {
  meetingUrl: string;
  uid: string | null | undefined;
  joinLinkBase: string | undefined | null;
  webappUrl: string;
}): string {
  if (!isHttpUrl(meetingUrl) || meetingUrl.startsWith(`${webappUrl}/video/`)) return meetingUrl;
  return getJoinLink(joinLinkBase, uid) ?? meetingUrl;
}

/** Picks where a join link sends someone: the meeting when it is time, else the booking page. */
export function getJoinTarget({
  now,
  status,
  startTime,
  endTime,
  videoCallUrl,
  location,
  bookingPageUrl,
  joinLinkBase,
}: {
  now: Date;
  status: string;
  startTime: Date;
  endTime: Date;
  videoCallUrl: unknown;
  location: string | null;
  bookingPageUrl: string;
  joinLinkBase: string | undefined | null;
}): string {
  if (status !== "ACCEPTED") return bookingPageUrl;
  const opens = startTime.getTime() - JOIN_OPENS_BEFORE_MS;
  const closes = endTime.getTime() + JOIN_CLOSES_AFTER_MS;
  if (now.getTime() < opens || now.getTime() > closes) return bookingPageUrl;

  const meetingUrl = isHttpUrl(videoCallUrl) ? videoCallUrl : isHttpUrl(location) ? location : null;
  const base = (joinLinkBase ?? "").trim().replace(/\/+$/, "");
  if (!meetingUrl || (base && meetingUrl.startsWith(`${base}/`))) return bookingPageUrl;
  return meetingUrl;
}
