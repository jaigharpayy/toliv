import { describe, expect, it } from "vitest";
import { ownerEnquiryQuerySchema, ownerEnquirySubmissionSchema } from "../src/schemas/owner-enquiry.schema.js";

const valid = { submissionKey: "submission-key-123456", spaceType: "Studio", locality: "Koramangala", capacity: 4, nightlyRatePaise: 125000, ownerName: "Owner Name", ownerPhone: "+91 9876543210", notes: "Available soon" };

describe("Owner enquiry validation", () => {
  it("accepts the public payload and normalizes bounded fields", () => {
    const parsed = ownerEnquirySubmissionSchema.parse(valid);
    expect(parsed.ownerName).toBe("Owner Name");
    expect(parsed.capacity).toBe(4);
  });
  it("rejects invalid capacity, space type and contact data", () => {
    expect(() => ownerEnquirySubmissionSchema.parse({ ...valid, capacity: 501 })).toThrow();
    expect(() => ownerEnquirySubmissionSchema.parse({ ...valid, spaceType: "Unknown" })).toThrow();
    expect(() => ownerEnquirySubmissionSchema.parse({ ...valid, ownerPhone: "not-a-phone" })).toThrow();
  });
  it("supports server-backed status pagination filters", () => {
    expect(ownerEnquiryQuerySchema.parse({ status: "CONTACTED", page: "2", pageSize: "10" })).toMatchObject({ status: "CONTACTED", page: 2, pageSize: 10 });
  });
});
