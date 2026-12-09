import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db/prisma.js";
import { requireOperations } from "../middleware/auth.js";
import { HttpError } from "../middleware/error.js";
import {
  archiveUnitSchema,
  createUnitBlockSchema,
  inventoryQuerySchema,
  updateUnitBlockSchema,
  validateBlockDates,
} from "../schemas/unit.schema.js";
import { formatIsoDateUtc, listDates, nightsBetween, parseIsoDateUtc, todayIso } from "../utils/dates.js";
import { objectIdSchema } from "../utils/slug.js";

const MS_PER_DAY = 24 * 60 * 60 * 1000;

async function assertBlockFitsCapacity(
  unitId: string,
  unitCapacity: number,
  from: string,
  to: string,
  blockedQuantity: number,
  excludeBlockId?: string,
) {
  if (blockedQuantity > unitCapacity) {
    throw new HttpError(
      400,
      "EXCEEDS_CAPACITY",
      `Blocked quantity (${blockedQuantity}) cannot exceed unit capacity (${unitCapacity})`,
    );
  }

  const overlapping = await prisma.unitBlock.findMany({
    where: {
      unitId,
      archived: false,
      ...(excludeBlockId ? { id: { not: excludeBlockId } } : {}),
      from: { lt: to },
      to: { gt: from },
    },
    select: { from: true, to: true, blockedQuantity: true },
  });

  const nightCount = nightsBetween(from, to);
  for (const date of listDates(from, nightCount)) {
    const existingBlocked = overlapping
      .filter((b) => b.from <= date && b.to > date)
      .reduce((sum, b) => sum + b.blockedQuantity, 0);

    if (existingBlocked + blockedQuantity > unitCapacity) {
      throw new HttpError(
        409,
        "BLOCK_CAPACITY_CONFLICT",
        `Total blocked quantity on ${date} (${existingBlocked + blockedQuantity}) exceeds unit capacity (${unitCapacity})`,
      );
    }
  }
}

export const adminInventoryRouter = Router();
adminInventoryRouter.use(...requireOperations("inventory"));

adminInventoryRouter.get("/", async (req, res) => {
  const query = inventoryQuerySchema.parse(req.query);
  const from = query.from ?? todayIso();
  const dates = listDates(from, query.days);
  const startDate = parseIsoDateUtc(from)!;
  const windowEnd = formatIsoDateUtc(new Date(startDate.getTime() + query.days * MS_PER_DAY));

  const units = await prisma.unit.findMany({
    where: {
      archived: false,
      ...(query.propertyId ? { propertyId: query.propertyId } : {}),
      ...(query.unitId ? { id: query.unitId } : {}),
    },
    include: {
      property: {
        select: { id: true, name: true, locality: true, zone: true },
      },
      blocks: {
        where: {
          archived: false,
          from: { lt: windowEnd },
          to: { gt: from },
        },
        orderBy: { from: "asc" },
      },
    },
    orderBy: [{ propertyId: "asc" }, { name: "asc" }],
  });

  const inventory = units.map((unit) => {
    const calendar = dates.map((date) => {
      const blockedQuantity = unit.blocks
        .filter((b) => b.from <= date && b.to > date)
        .reduce((sum, b) => sum + b.blockedQuantity, 0);
      const effectiveBlocked = Math.min(unit.capacity, blockedQuantity);
      const availableQuantity = unit.isActive ? Math.max(0, unit.capacity - effectiveBlocked) : 0;

      return {
        date,
        capacity: unit.capacity,
        blockedQuantity: effectiveBlocked,
        availableQuantity,
      };
    });

    return {
      id: unit.id,
      propertyId: unit.propertyId,
      property: unit.property,
      name: unit.name,
      roomOption: unit.roomOption,
      kind: unit.kind,
      capacity: unit.capacity,
      isActive: unit.isActive,
      blocks: unit.blocks,
      calendar,
    };
  });

  res.status(200).json({ from, windowEnd, dates, units: inventory });
});

adminInventoryRouter.get("/blocks", async (req, res) => {
  const unitIdRaw = req.query["unitId"];
  const includeArchived = req.query["includeArchived"] === "true";
  const unitId = typeof unitIdRaw === "string" && unitIdRaw ? objectIdSchema.parse(unitIdRaw) : undefined;

  const blocks = await prisma.unitBlock.findMany({
    where: {
      ...(unitId ? { unitId } : {}),
      ...(includeArchived ? {} : { archived: false }),
    },
    include: {
      unit: {
        select: { id: true, name: true, propertyId: true, capacity: true },
      },
    },
    orderBy: { from: "asc" },
  });

  res.status(200).json({ blocks });
});

adminInventoryRouter.post("/blocks", async (req, res) => {
  const input = createUnitBlockSchema.parse(req.body);

  const unit = await prisma.unit.findUnique({
    where: { id: input.unitId },
    select: { id: true, capacity: true, archived: true },
  });

  if (!unit || unit.archived) {
    throw new HttpError(400, "INVALID_UNIT", "Select an active, non-archived unit");
  }

  await assertBlockFitsCapacity(
    unit.id,
    unit.capacity,
    input.from,
    input.to,
    input.blockedQuantity,
  );

  const block = await prisma.unitBlock.create({
    data: {
      unitId: input.unitId,
      from: input.from,
      to: input.to,
      blockedQuantity: input.blockedQuantity,
      reason: input.reason,
      createdById: req.authUser!.id,
    },
  });

  res.status(201).json({ block });
});

adminInventoryRouter.patch("/blocks/:id", async (req, res) => {
  const id = objectIdSchema.parse(req.params["id"]);
  const input = updateUnitBlockSchema.parse(req.body);

  const existing = await prisma.unitBlock.findUnique({
    where: { id },
    include: {
      unit: { select: { id: true, capacity: true, archived: true } },
    },
  });

  if (!existing) {
    throw new HttpError(404, "NOT_FOUND", "Unit block not found");
  }

  const nextFrom = input.from ?? existing.from;
  const nextTo = input.to ?? existing.to;
  const nextQty = input.blockedQuantity ?? existing.blockedQuantity;

  const dateCheck = z
    .object({ from: z.string(), to: z.string() })
    .superRefine((d, ctx) => validateBlockDates(d.from, d.to, ctx))
    .safeParse({ from: nextFrom, to: nextTo });

  if (!dateCheck.success) {
    throw dateCheck.error;
  }

  if (!existing.archived) {
    await assertBlockFitsCapacity(
      existing.unitId,
      existing.unit.capacity,
      nextFrom,
      nextTo,
      nextQty,
      existing.id,
    );
  }

  const block = await prisma.unitBlock.update({
    where: { id },
    data: {
      ...(input.from !== undefined ? { from: input.from } : {}),
      ...(input.to !== undefined ? { to: input.to } : {}),
      ...(input.blockedQuantity !== undefined ? { blockedQuantity: input.blockedQuantity } : {}),
      ...(input.reason !== undefined ? { reason: input.reason } : {}),
      updatedById: req.authUser!.id,
    },
  });

  res.status(200).json({ block });
});

adminInventoryRouter.patch("/blocks/:id/archive", async (req, res) => {
  const id = objectIdSchema.parse(req.params["id"]);
  const { archived } = archiveUnitSchema.parse(req.body);

  const existing = await prisma.unitBlock.findUnique({
    where: { id },
    include: { unit: { select: { id: true, capacity: true } } },
  });
  if (!existing) {
    throw new HttpError(404, "NOT_FOUND", "Unit block not found");
  }

  if (!archived && existing.archived) {
    await assertBlockFitsCapacity(
      existing.unitId,
      existing.unit.capacity,
      existing.from,
      existing.to,
      existing.blockedQuantity,
      existing.id,
    );
  }

  const block = await prisma.unitBlock.update({
    where: { id },
    data: {
      archived,
      updatedById: req.authUser!.id,
    },
  });

  res.status(200).json({ block });
});
