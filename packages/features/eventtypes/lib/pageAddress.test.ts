import { describe, expect, it } from "vitest";
import { checkPageAddress, isPageAddressEmail, normalizePageAddress, pageAddressEmail } from "./pageAddress";

describe("checkPageAddress", () => {
  it("accepts short lower-case names", () => {
    expect(checkPageAddress("acme")).toBe("ok");
    expect(checkPageAddress("a")).toBe("ok");
    expect(checkPageAddress("acme-sales2")).toBe("ok");
  });

  it("refuses other formats", () => {
    expect(checkPageAddress("")).toBe("bad");
    expect(checkPageAddress("Acme")).toBe("bad");
    expect(checkPageAddress("-acme")).toBe("bad");
    expect(checkPageAddress("acme-")).toBe("bad");
    expect(checkPageAddress("ac me")).toBe("bad");
    expect(checkPageAddress("a".repeat(41))).toBe("bad");
  });

  it("refuses the app's own paths", () => {
    expect(checkPageAddress("event-types")).toBe("reserved");
    expect(checkPageAddress("api")).toBe("reserved");
    expect(checkPageAddress("d")).toBe("reserved");
  });
});

describe("page address emails", () => {
  it("round-trips", () => {
    expect(isPageAddressEmail(pageAddressEmail("acme"))).toBe(true);
    expect(isPageAddressEmail("ACME@PAGE-ADDRESS.INVALID")).toBe(true);
  });

  it("is false for people and empty values", () => {
    expect(isPageAddressEmail("alex@example.com")).toBe(false);
    expect(isPageAddressEmail(null)).toBe(false);
    expect(isPageAddressEmail(undefined)).toBe(false);
  });
});

describe("normalizePageAddress", () => {
  it("trims and lower-cases", () => {
    expect(normalizePageAddress("  Acme ")).toBe("acme");
  });
});
