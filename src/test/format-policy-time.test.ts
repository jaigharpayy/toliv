import { describe, expect, it } from "vitest";
import { formatPolicyTime } from "@/lib/format-policy-time";

describe("formatPolicyTime", () => {
  it("formats midnight, noon, morning and evening", () => {
    expect(formatPolicyTime("00:00 09:05 12:00 22:00")).toBe("12:00 AM 9:05 AM 12:00 PM 10:00 PM");
  });
  it("formats both sides of a time range", () => {
    expect(formatPolicyTime("09:00–17:00")).toBe("9:00 AM–5:00 PM");
  });
  it("preserves already formatted AM/PM values", () => {
    expect(formatPolicyTime("12:00 PM and 09:00 AM")).toBe("12:00 PM and 09:00 AM");
  });
  it("leaves invalid time strings unchanged", () => {
    expect(formatPolicyTime("25:00, 12:60, 7:5")).toBe("25:00, 12:60, 7:5");
  });
  it("does not alter unrelated numbers, dates, prices or phone text", () => {
    const value = "2026-12-11 · ₹12,000 · 5 nights · +91 8307396042";
    expect(formatPolicyTime(value)).toBe(value);
  });
  it("formats policy prose without changing its wording", () => {
    expect(formatPolicyTime("Quiet hours from 22:00")).toBe("Quiet hours from 10:00 PM");
    expect(formatPolicyTime("Check-in from 12:00")).toBe("Check-in from 12:00 PM");
    expect(formatPolicyTime("Check-out by 11:00")).toBe("Check-out by 11:00 AM");
  });
});
