const STORED_LOGO = /^\/api\/avatar\/[0-9a-f-]{36}\.png$/;
const UPLOADED_LOGO = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;
export const PAGE_LOGO_MAX_LENGTH = 2_000_000;

export type PageProfile = { name: string; logo: string | null };

/** The name and logo a page shows guests instead of a person, or null when it has no name. */
export function getPageProfile(metadata: unknown): PageProfile | null {
  const profile = (metadata as { pageProfile?: { name?: unknown; logo?: unknown } } | null)?.pageProfile;
  const name = typeof profile?.name === "string" ? profile.name.trim() : "";
  if (!name) return null;
  const logo = typeof profile?.logo === "string" && STORED_LOGO.test(profile.logo) ? profile.logo : null;
  return { name, logo };
}

/** Whether a page logo sent with an update is kept as it is, uploaded, or refused. */
export function checkPageLogo(logo: string | undefined): "keep" | "upload" | "bad" {
  if (!logo || STORED_LOGO.test(logo)) return "keep";
  if (logo.length <= PAGE_LOGO_MAX_LENGTH && UPLOADED_LOGO.test(logo)) return "upload";
  return "bad";
}

/** Up to two first letters of a name, for when there is no logo. */
export function getPageInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0].toUpperCase())
    .join("");
}
