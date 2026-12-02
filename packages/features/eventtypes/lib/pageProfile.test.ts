import { describe, expect, it } from "vitest";
import { checkPageLogo, getPageInitials, getPageProfile, PAGE_LOGO_MAX_LENGTH } from "./pageProfile";

const STORED = "/api/avatar/0b6c4a1e-2f3d-4e5f-8a9b-0c1d2e3f4a5b.png";
const PNG = "data:image/png;base64,iVBORw0KGgo=";

describe("getPageProfile", () => {
  it("is null without a name", () => {
    expect(getPageProfile(null)).toBeNull();
    expect(getPageProfile({})).toBeNull();
    expect(getPageProfile({ pageProfile: { name: "  ", logo: STORED } })).toBeNull();
  });

  it("gives the trimmed name and a stored logo", () => {
    expect(getPageProfile({ pageProfile: { name: " Acme ", logo: STORED } })).toEqual({
      name: "Acme",
      logo: STORED,
    });
  });

  it("leaves out a logo that isn't a stored one", () => {
    expect(
      getPageProfile({ pageProfile: { name: "Acme", logo: "https://tracker.example.com/x.png" } })
    ).toEqual({ name: "Acme", logo: null });
    expect(getPageProfile({ pageProfile: { name: "Acme", logo: PNG } })?.logo).toBeNull();
  });
});

describe("checkPageLogo", () => {
  it("keeps no logo and a stored one", () => {
    expect(checkPageLogo(undefined)).toBe("keep");
    expect(checkPageLogo("")).toBe("keep");
    expect(checkPageLogo(STORED)).toBe("keep");
  });

  it("uploads a PNG, JPEG or WebP image", () => {
    expect(checkPageLogo(PNG)).toBe("upload");
    expect(checkPageLogo("data:image/jpeg;base64,/9j/4AAQ")).toBe("upload");
    expect(checkPageLogo("data:image/webp;base64,UklGRg==")).toBe("upload");
  });

  it("refuses other addresses, SVG and oversized images", () => {
    expect(checkPageLogo("https://example.com/logo.png")).toBe("bad");
    expect(checkPageLogo("javascript:alert(1)")).toBe("bad");
    expect(checkPageLogo("data:image/svg+xml;base64,PHN2Zz4=")).toBe("bad");
    expect(checkPageLogo(`data:image/png;base64,${"A".repeat(PAGE_LOGO_MAX_LENGTH)}`)).toBe("bad");
  });
});

describe("getPageInitials", () => {
  it("takes up to two first letters", () => {
    expect(getPageInitials("Acme")).toBe("A");
    expect(getPageInitials("globex corporation ltd")).toBe("GC");
    expect(getPageInitials("")).toBe("");
  });
});
