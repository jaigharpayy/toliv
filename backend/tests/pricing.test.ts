import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockPrisma } = vi.hoisted(() => ({
  mockPrisma: { unit: { findUnique: vi.fn() } },
}));

vi.mock("../src/db/prisma.js", () => ({ prisma: mockPrisma }));

import { calculatePrice } from "../src/services/pricing.js";

describe("room-level pricing", () => {
  beforeEach(() => vi.clearAllMocks());

  it("uses configured room rates and ignores the property published range", async () => {
    mockPrisma.unit.findUnique.mockResolvedValue({ monthlyRent: 3000000, dailyRate: 120000 });

    await expect(
      calculatePrice({
        unitId: "675400000000000000000031",
        checkIn: "2099-01-01",
        checkOut: "2099-01-03",
        quantity: 2,
      }),
    ).resolves.toMatchObject({
      nightlyPaise: 120000,
      rentPaise: 480000,
      depositPaise: 3000000,
      depositTotal: 6000000,
    });
    expect(mockPrisma.unit.findUnique).toHaveBeenCalledWith({
      where: { id: "675400000000000000000031" },
      select: { monthlyRent: true, dailyRate: true },
    });
  });

  it("rejects a room with missing pricing instead of inventing a rate", async () => {
    mockPrisma.unit.findUnique.mockResolvedValue({ monthlyRent: null, dailyRate: 1200 });

    await expect(
      calculatePrice({
        unitId: "675400000000000000000031",
        checkIn: "2099-01-01",
        checkOut: "2099-01-03",
        quantity: 1,
      }),
    ).rejects.toMatchObject({ statusCode: 400, code: "NO_PRICING" });
  });
});
