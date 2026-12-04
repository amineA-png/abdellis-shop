import { describe, expect, it } from "vitest";
import { isMobile, normPhone, toE164 } from "../src/lib/phone";

describe("phone", () => {
  it("normalises", () => {
    expect(normPhone("+213 772 99 75 27")).toBe("0772997527");
    expect(normPhone("00213-559-86-07-05")).toBe("0559860705");
    expect(normPhone("213559860705")).toBe("0559860705");
  });
  it("detects mobiles", () => {
    expect(isMobile("0559860705")).toBe(true);
    expect(isMobile("+213 772 99 75 27")).toBe(true);
    expect(isMobile("021123456")).toBe(false);
    expect(isMobile("12345")).toBe(false);
  });
  it("E.164", () => {
    expect(toE164("0772 99 75 27")).toBe("+213772997527");
  });
});
