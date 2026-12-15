import { Router } from "express";
import { Prisma } from "@prisma/client";
import { prisma } from "../db/prisma.js";
import { hasPermission } from "../auth/permissions.js";
import { requireOperations } from "../middleware/auth.js";
import { HttpError } from "../middleware/error.js";
import {
  archiveUnitSchema,
  createUnitSchema,
  bulkCreateUnitSchema,
  unitQuerySchema,
  updateUnitSchema,
} from "../schemas/unit.schema.js";
import { UnitBlockState } from "@prisma/client";
import { withUnitLock } from "../services/inventory.js";

function derivedDailyRate(monthlyRent: number | null | undefined) {
  return monthlyRent == null ? null : Math.round(monthlyRent / 30);
}
import { listDates, nightsBetween, todayIso } from "../utils/dates.js";
import { objectIdSchema } from "../utils/slug.js";

const unitInclude = {
  property: {
    select: {
      id: true,
      name: true,
      locality: true,
      zone: true,
      roomOptions: true,
      archived: true,
    },
  },
} as const;

export const adminUnitsRouter = Router();
adminUnitsRouter.use(...requireOperations("units"));

adminUnitsRouter.get("/", async (req, res) => {
  const query = unitQuerySchema.parse(req.query);
  const units = await prisma.unit.findMany({
    where: {
      ...(query.propertyId ? { propertyId: query.propertyId } : {}),
      ...(query.includeArchived ? {} : { archived: false }),
    },
    include: unitInclude,
    orderBy: [{ propertyId: "asc" }, { name: "asc" }],
  });

  res.status(200).json({ units });
});

adminUnitsRouter.get("/:id", async (req, res) => {
  const id = objectIdSchema.parse(req.params["id"]);
  const unit = await prisma.unit.findUnique({
    where: { id },
    include: unitInclude,
  });

  if (!unit) {
    throw new HttpError(404, "NOT_FOUND", "Unit not found");
  }

  res.status(200).json({ unit });
});

adminUnitsRouter.post("/", async (req, res) => {
  const input = createUnitSchema.parse(req.body);

  const property = await prisma.property.findUnique({
    where: { id: input.propertyId },
    select: { id: true, archived: true, roomOptions: true },
  });

  if (!property || property.archived) {
    throw new HttpError(400, "INVALID_PROPERTY", "Select an active, non-archived property");
  }

  if (!property.roomOptions.includes(input.roomOption)) {
    throw new HttpError(
      400,
      "INVALID_ROOM_OPTION",
      `Property does not support room option ${input.roomOption}`,
    );
  }

  const unit = await prisma.unit.create({
    data: {
      propertyId: input.propertyId,
      name: input.name,
      roomOption: input.roomOption,
      kind: input.kind,
      capacity: input.capacity,
      ...(input.monthlyRent !== undefined
        ? { monthlyRent: input.monthlyRent, dailyRate: derivedDailyRate(input.monthlyRent) }
        : {}),
      isActive: input.isActive,
      createdById: req.authUser!.id,
    },
    include: unitInclude,
  });

  res.status(201).json({ unit });
});

adminUnitsRouter.post("/bulk", async (req, res) => {
  const input = bulkCreateUnitSchema.parse(req.body);
  const property = await prisma.property.findUnique({
    where: { id: input.propertyId },
    select: { id: true, archived: true, roomOptions: true },
  });
  if (!property || property.archived)
    throw new HttpError(400, "INVALID_PROPERTY", "Select an active, non-archived property");
  if (!property.roomOptions.includes(input.roomOption))
    throw new HttpError(
      400,
      "INVALID_ROOM_OPTION",
      `Property does not support room option ${input.roomOption}`,
    );

  const prefix = input.namePrefix.trim();
  const separator = /\s$/.test(input.namePrefix) ? "" : " ";
  const names = Array.from(
    { length: input.count },
    (_, i) => `${prefix}${separator}${input.startNumber + i}`,
  );
  if (new Set(names).size !== names.length)
    throw new HttpError(400, "DUPLICATE_UNIT_NAMES", "Generated room names must be unique");
  try {
    const units = await prisma.$transaction(async (tx) => {
      const existing = await tx.unit.findMany({
        where: { propertyId: input.propertyId, name: { in: names } },
        select: { name: true },
      });
      if (existing.length)
        throw new HttpError(
          409,
          "DUPLICATE_UNIT_NAMES",
          `Room already exists: ${existing[0]!.name}`,
        );
      return Promise.all(
        names.map((name) =>
          tx.unit.create({
            data: {
              propertyId: input.propertyId,
              name,
              roomOption: input.roomOption,
              kind: input.kind,
              capacity: input.capacity,
              isActive: input.isActive,
              ...(input.monthlyRent !== undefined
                ? { monthlyRent: input.monthlyRent, dailyRate: derivedDailyRate(input.monthlyRent) }
                : {}),
              createdById: req.authUser!.id,
            },
            include: unitInclude,
          }),
        ),
      );
    });
    res.status(201).json({ units });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      throw new HttpError(
        409,
        "DUPLICATE_UNIT_NAMES",
        "One or more generated room names already exist",
      );
    }
    throw err;
  }
});

adminUnitsRouter.patch("/:id", async (req, res) => {
  const id = objectIdSchema.parse(req.params["id"]);
  const input = updateUnitSchema.parse(req.body);

  const existing = await prisma.unit.findUnique({
    where: { id },
    include: unitInclude,
  });

  if (!existing) {
    throw new HttpError(404, "NOT_FOUND", "Unit not found");
  }

  if (input.roomOption && !existing.property.roomOptions.includes(input.roomOption)) {
    throw new HttpError(
      400,
      "INVALID_ROOM_OPTION",
      `Property does not support room option ${input.roomOption}`,
    );
  }

  const unit = await withUnitLock(
    id,
    async (tx) => {
      if (input.capacity !== undefined && input.capacity < existing.capacity) {
        const blocks = await tx.unitBlock.findMany({
          where: {
            unitId: id,
            archived: false,
            state: UnitBlockState.BLOCKED,
            to: { gt: todayIso() },
          },
          select: { from: true, to: true, blockedQuantity: true },
        });
        // Peak simultaneous blocked quantity on any future night.
        const peak = Math.max(
          0,
          ...blocks.flatMap((block) =>
            listDates(block.from, nightsBetween(block.from, block.to)).map((date) =>
              blocks
                .filter((b) => b.from <= date && b.to > date)
                .reduce((sum, b) => sum + b.blockedQuantity, 0),
            ),
          ),
        );
        if (peak > input.capacity) {
          throw new HttpError(
            400,
            "CAPACITY_CONFLICT",
            `Cannot lower capacity below active block quantity (${peak})`,
          );
        }
      }

      return tx.unit.update({
        where: { id },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.roomOption !== undefined ? { roomOption: input.roomOption } : {}),
          ...(input.kind !== undefined ? { kind: input.kind } : {}),
          ...(input.capacity !== undefined ? { capacity: input.capacity } : {}),
          ...(input.monthlyRent !== undefined
            ? { monthlyRent: input.monthlyRent, dailyRate: derivedDailyRate(input.monthlyRent) }
            : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
          updatedById: req.authUser!.id,
        },
        include: unitInclude,
      });
    },
    input.expectedRevision,
  );

  res.status(200).json({ unit });
});

adminUnitsRouter.delete("/:id", async (req, res) => {
  if (!hasPermission(req.authUser!, "units.write")) {
    throw new HttpError(403, "FORBIDDEN", "You do not have permission to delete rooms");
  }
  const id = objectIdSchema.parse(req.params["id"]);
  const existing = await prisma.unit.findUnique({ where: { id }, select: { id: true } });
  if (!existing) {
    throw new HttpError(404, "NOT_FOUND", "Unit not found");
  }

  await withUnitLock(id, async (tx) => {
    const dependentBlocks = await tx.unitBlock.count({ where: { unitId: id } });
    if (dependentBlocks > 0) {
      throw new HttpError(
        409,
        "HAS_DEPENDENTS",
        `Cannot delete: ${dependentBlocks} block record(s) reference this room. Remove all blocks first.`,
      );
    }
    const dependentBookings = await tx.booking.count({ where: { unitId: id } });
    if (dependentBookings > 0) {
      throw new HttpError(
        409,
        "HAS_BOOKINGS",
        `Cannot delete: ${dependentBookings} booking(s) reference this room. Archive instead.`,
      );
    }
    await tx.unit.delete({ where: { id } });
  });

  res.status(200).json({ deleted: true });
});

adminUnitsRouter.patch("/:id/archive", async (req, res) => {
  const id = objectIdSchema.parse(req.params["id"]);
  const { archived } = archiveUnitSchema.parse(req.body);

  const existing = await prisma.unit.findUnique({ where: { id }, select: { id: true } });
  if (!existing) {
    throw new HttpError(404, "NOT_FOUND", "Unit not found");
  }

  const unit = await prisma.unit.update({
    where: { id },
    data: {
      archived,
      updatedById: req.authUser!.id,
    },
    include: unitInclude,
  });

  res.status(200).json({ unit });
});
