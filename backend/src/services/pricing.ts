import { prisma } from "../db/prisma.js";
import { HttpError } from "../middleware/error.js";
import { nightsBetween } from "../utils/dates.js";

export interface PriceCalcInput {
  unitId: string;
  checkIn: string;
  checkOut: string;
  quantity: number;
}

export interface PriceCalcResult {
  nightlyPaise: number;
  depositPaise: number;
  nights: number;
  quantity: number;
  basis: string;
  rentPaise: number;
  depositTotal: number;
}

export async function calculatePrice(input: PriceCalcInput): Promise<PriceCalcResult> {
  const unit = await prisma.unit.findUnique({
    where: { id: input.unitId },
    select: { monthlyRent: true, dailyRate: true },
  });
  if (!unit) throw new HttpError(404, "NOT_FOUND", "Unit not found");

  const n = nightsBetween(input.checkIn, input.checkOut);
  if (n < 1) throw new HttpError(400, "INVALID_DATES", "Stay must be at least one night");

  const monthlyRent = unit.monthlyRent;
  const dailyRate = unit.dailyRate;
  if (!monthlyRent || monthlyRent <= 0 || !dailyRate || dailyRate <= 0) {
    throw new HttpError(
      400,
      "NO_PRICING",
      "This room has no complete pricing configuration. Set its monthly rent and daily rate first.",
    );
  }

  // Unit pricing is stored in integer paise. The persisted daily rate has already
  // been rounded by the unit write path from monthlyRent / 30.
  const nightlyPaise = dailyRate;
  const rentPaise = nightlyPaise * n * input.quantity;
  const depositPaise = monthlyRent;
  const depositTotal = depositPaise * input.quantity;

  return {
    nightlyPaise,
    depositPaise,
    nights: n,
    quantity: input.quantity,
    basis: "Nightly",
    rentPaise,
    depositTotal,
  };
}
