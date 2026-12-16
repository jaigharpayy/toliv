import { describe, expect, it } from "vitest";
import { buildWhatsAppUrl } from "./inventory";

describe("owner WhatsApp handoff", () => {
  it("uses owner terminology and maps owner fields", () => {
    const url = buildWhatsAppUrl({ ownerEnquiry: true, room: "Studio", area: "HSR", capacity: 5, nightlyRate: 1200, ownerName: "Asha", ownerPhone: "+919999999999", request: "Ready in July" });
    const message = decodeURIComponent(url.split("?text=")[1] ?? "");
    expect(message).toContain("PROPERTY OWNER ENQUIRY");
    expect(message).toContain("Capacity: 5");
    expect(message).not.toContain("Guests:");
    expect(message).toContain("Owner phone: +919999999999");
  });
});
