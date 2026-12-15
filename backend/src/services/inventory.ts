import { Prisma, UnitBlockState } from "@prisma/client";
import { prisma } from "../db/prisma.js";
import { HttpError } from "../middleware/error.js";
import { formatIsoDateUtc, listDates, nightsBetween, parseIsoDateUtc } from "../utils/dates.js";

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Availability of one unit on one date. A ready-to-sell unit is available by default;
 * capacity is reduced only by allocations (manual blocks today, confirmed bookings in Phase 3).
 * - AVAILABLE: nothing allocated (green)
 * - PARTIAL: some places allocated (amber)
 * - FULL: every place allocated (red)
 * - INACTIVE: unit inactive or property not published (grey); nothing is offered
 */
export type AvailabilityStatus = "AVAILABLE" | "PARTIAL" | "FULL" | "INACTIVE";

export interface CalendarCell {
  date: string;
  status: AvailabilityStatus;
  capacity: number;
  allocatedQuantity: number;
  /** Kept for API compatibility: equals allocatedQuantity. */
  blockedQuantity: number;
  availableQuantity: number;
}

/** Anything that consumes unit capacity over a checkout-exclusive date range. */
export interface Allocation {
  from: string;
  to: string;
  quantity: number;
}

interface BlockLike {
  from: string;
  to: string;
  blockedQuantity: number;
  state: UnitBlockState;
}

/**
 * Converts stored blocks into allocations. Legacy CONFIRMED_OPEN records (from the earlier
 * "confirm availability" model) hold no capacity and are ignored, never deleted.
 * Phase 3: append confirmed bookings here (cancelled bookings simply stop being returned).
 */
export function blockAllocations(blocks: BlockLike[]): Allocation[] {
  return blocks
    .filter((b) => b.state === UnitBlockState.BLOCKED)
    .map((b) => ({ from: b.from, to: b.to, quantity: b.blockedQuantity }));
}

export function allocatedOn(allocations: Allocation[], date: string) {
  return allocations
    .filter((a) => a.from <= date && a.to > date)
    .reduce((sum, a) => sum + a.quantity, 0);
}

export function buildCalendar(
  unit: { capacity: number; sellable: boolean; allocations: Allocation[] },
  dates: string[],
): CalendarCell[] {
  return dates.map((date) => {
    const allocated = Math.min(unit.capacity, allocatedOn(unit.allocations, date));
    const status: AvailabilityStatus = !unit.sellable
      ? "INACTIVE"
      : allocated === 0
        ? "AVAILABLE"
        : allocated >= unit.capacity
          ? "FULL"
          : "PARTIAL";
    const available = unit.sellable ? unit.capacity - allocated : 0;
    return {
      date,
      status,
      capacity: unit.capacity,
      allocatedQuantity: allocated,
      blockedQuantity: allocated,
      availableQuantity: available,
    };
  });
}

export function calendarWindow(from: string, days: number) {
  const start = parseIsoDateUtc(from)!;
  return {
    dates: listDates(from, days),
    windowEnd: formatIsoDateUtc(new Date(start.getTime() + days * MS_PER_DAY)),
  };
}

/** Loads units (already scoped by the caller's where clause) with their calendar.
 * Includes confirmed booking allocations alongside manual blocks. */
export async function loadInventory(where: Prisma.UnitWhereInput, from: string, days: number) {
  const { dates, windowEnd } = calendarWindow(from, days);
  const units = await prisma.unit.findMany({
    where: { archived: false, ...where },
    include: {
      property: {
        select: {
          id: true,
          name: true,
          locality: true,
          zone: true,
          status: true,
          archived: true,
          monthlyMin: true,
          monthlyMax: true,
        },
      },
      blocks: {
        where: { archived: false, from: { lt: windowEnd }, to: { gt: from } },
        orderBy: { from: "asc" },
      },
    },
    orderBy: [{ propertyId: "asc" }, { name: "asc" }],
  });

  const unitIds = units.map((u) => u.id);
  const bookings = unitIds.length
    ? await prisma.booking.findMany({
        where: {
          unitId: { in: unitIds },
          status: { in: ["CONFIRMED", "CHECKED_IN", "EXTENDED"] },
          checkIn: { lt: windowEnd },
          checkOut: { gt: from },
        },
        select: { unitId: true, checkIn: true, checkOut: true, quantity: true },
      })
    : [];

  const bookingsByUnit = new Map<string, Allocation[]>();
  for (const b of bookings) {
    const list = bookingsByUnit.get(b.unitId) ?? [];
    list.push({ from: b.checkIn, to: b.checkOut, quantity: b.quantity });
    bookingsByUnit.set(b.unitId, list);
  }

  return {
    from,
    windowEnd,
    dates,
    units: units.map((unit) => {
      const allAllocations = [
        ...blockAllocations(unit.blocks),
        ...(bookingsByUnit.get(unit.id) ?? []),
      ];
      const sellable =
        unit.isActive && unit.property.status === "PUBLISHED" && !unit.property.archived;
      return {
        id: unit.id,
        propertyId: unit.propertyId,
        property: unit.property,
        name: unit.name,
        roomOption: unit.roomOption,
        kind: unit.kind,
        capacity: unit.capacity,
        monthlyRent: unit.monthlyRent,
        dailyRate: unit.dailyRate,
        isActive: unit.isActive,
        revision: unit.revision,
        blocks: unit.blocks,
        sellable,
        calendar: buildCalendar(
          { capacity: unit.capacity, sellable, allocations: allAllocations },
          dates,
        ),
      };
    }),
  };
}

type Tx = Prisma.TransactionClient;
export interface LockedUnit {
  id: string;
  capacity: number;
  archived: boolean;
  revision: number;
}

/**
 * Runs an inventory write inside a transaction that first bumps the unit's revision.
 * MongoDB serialises writes to the same document, so two concurrent writers on one unit
 * cannot both pass their capacity checks: the loser fails with a write conflict (409).
 * When expectedRevision is given, a stale client view is rejected as well.
 */
export async function withUnitLock<T>(
  unitId: string,
  fn: (tx: Tx, unit: LockedUnit) => Promise<T>,
  expectedRevision?: number,
): Promise<T> {
  try {
    return await prisma.$transaction(async (tx) => {
      const unit = await tx.unit.update({
        where: { id: unitId },
        data: { revision: { increment: 1 } },
        select: { id: true, capacity: true, archived: true, revision: true },
      });
      if (expectedRevision !== undefined && unit.revision - 1 !== expectedRevision) {
        throw new HttpError(
          409,
          "STALE_REVISION",
          "This unit was changed by someone else. Reload and try again.",
        );
      }
      return fn(tx, unit);
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError) {
      if (err.code === "P2025") throw new HttpError(404, "NOT_FOUND", "Unit not found");
      if (err.code === "P2002") {
        throw new HttpError(409, "ALREADY_BOOKED", "A booking already exists for this quotation");
      }
      if (err.code === "P2034") {
        throw new HttpError(
          409,
          "CONCURRENT_UPDATE",
          "Another inventory change for this unit is in progress. Try again.",
        );
      }
    }
    throw err;
  }
}

/**
 * Checks that a new or changed allocation fits the unit's capacity on every night, together
 * with every existing allocation. Runs inside withUnitLock, so concurrent writers serialise.
 * Phase 3 bookings must call this (with their own quantity) before confirming.
 */
export async function assertRangeFits(
  tx: Tx,
  unit: LockedUnit,
  range: { from: string; to: string; blockedQuantity: number },
  excludeBlockId?: string,
) {
  if (range.blockedQuantity > unit.capacity) {
    throw new HttpError(
      400,
      "EXCEEDS_CAPACITY",
      `Blocked quantity (${range.blockedQuantity}) cannot exceed unit capacity (${unit.capacity})`,
    );
  }
  const overlapping = await tx.unitBlock.findMany({
    where: {
      unitId: unit.id,
      archived: false,
      state: UnitBlockState.BLOCKED,
      ...(excludeBlockId ? { id: { not: excludeBlockId } } : {}),
      from: { lt: range.to },
      to: { gt: range.from },
    },
    select: { from: true, to: true, blockedQuantity: true },
  });
  const allocations: Allocation[] = overlapping.map((b) => ({
    from: b.from,
    to: b.to,
    quantity: b.blockedQuantity,
  }));

  const overlappingBookings = await tx.booking.findMany({
    where: {
      unitId: unit.id,
      status: { in: ["CONFIRMED", "CHECKED_IN", "EXTENDED"] },
      checkIn: { lt: range.to },
      checkOut: { gt: range.from },
    },
    select: { checkIn: true, checkOut: true, quantity: true },
  });
  for (const b of overlappingBookings) {
    allocations.push({ from: b.checkIn, to: b.checkOut, quantity: b.quantity });
  }
  for (const date of listDates(range.from, nightsBetween(range.from, range.to))) {
    const existing = allocatedOn(allocations, date);
    if (existing + range.blockedQuantity > unit.capacity) {
      throw new HttpError(
        409,
        "BLOCK_CAPACITY_CONFLICT",
        `Total allocated on ${date} (${existing + range.blockedQuantity}) exceeds unit capacity (${unit.capacity})`,
      );
    }
  }
}
