/** Address accounts own combined pages at `/<address>/<slug>`; they have no sign-in. */
export const PAGE_ADDRESS_EMAIL_DOMAIN = "page-address.invalid";

const ADDRESS_FORMAT = /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/;

/** Top-level paths of the app itself, which can't be an address. */
const RESERVED_ADDRESSES = new Set([
  "_next",
  "api",
  "apps",
  "auth",
  "availability",
  "booking",
  "booking-successful",
  "bookings",
  "cache",
  "d",
  "e2e",
  "embed",
  "enterprise",
  "event-types",
  "forms",
  "getting-started",
  "icons",
  "insights",
  "join",
  "login",
  "logout",
  "maintenance",
  "members",
  "more",
  "onboarding",
  "org",
  "payment",
  "refer",
  "reschedule",
  "router",
  "settings",
  "signin",
  "signup",
  "static",
  "team",
  "upgrade",
  "video",
  "workflows",
]);

export function pageAddressEmail(address: string): string {
  return `${address}@${PAGE_ADDRESS_EMAIL_DOMAIN}`;
}

export function isPageAddressEmail(email: string | null | undefined): boolean {
  return !!email && email.toLowerCase().endsWith(`@${PAGE_ADDRESS_EMAIL_DOMAIN}`);
}

/** Lower-cases and trims an address typed by a person. */
export function normalizePageAddress(raw: string): string {
  return raw.trim().toLowerCase();
}

/** "ok", "bad" (wrong format) or "reserved" (one of the app's own paths). */
export function checkPageAddress(address: string): "ok" | "bad" | "reserved" {
  if (!ADDRESS_FORMAT.test(address)) return "bad";
  if (RESERVED_ADDRESSES.has(address)) return "reserved";
  return "ok";
}
