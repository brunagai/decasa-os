import { describe, expect, it } from "vitest";
import { normalizePhone } from "@/lib/phone";

describe("normalizePhone", () => {
  it("keeps only digits", () => {
    expect(normalizePhone("(11) 98765-4321")).toBe("11987654321");
  });

  it("strips spaces and punctuation", () => {
    expect(normalizePhone("+55 11 99999-0000")).toBe("5511999990000");
  });

  it("returns empty string when there are no digits", () => {
    expect(normalizePhone("abc-xyz")).toBe("");
  });
});
