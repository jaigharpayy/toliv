import { Router } from "express";
import { prisma } from "../db/prisma.js";
import { requireOperations } from "../middleware/auth.js";
import { HttpError } from "../middleware/error.js";
import {
  archiveUnitSchema,
  createUnitSchema,
  unitQuerySchema,
  updateUnitSchema,
} from "../schemas/unit.schema.js";
import { todayIso } from "../utils/dates.js";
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
      isActive: input.isActive,
      createdById: req.authUser!.id,
    },
    include: unitInclude,
  });

  res.status(201).json({ unit });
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

  if (input.capacity !== undefined && input.capacity < existing.capacity) {
    const conflictingBlock = await prisma.unitBlock.findFirst({
      where: {
        unitId: id,
        archived: false,
        to: { gt: todayIso() },
        blockedQuantity: { gt: input.capacity },
      },
      select: { id: true, blockedQuantity: true },
    });

    if (conflictingBlock) {
      throw new HttpError(
        400,
        "CAPACITY_CONFLICT",
        `Cannot lower capacity below active block quantity (${conflictingBlock.blockedQuantity})`,
      );
    }
  }

  const unit = await prisma.unit.update({
    where: { id },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.roomOption !== undefined ? { roomOption: input.roomOption } : {}),
      ...(input.kind !== undefined ? { kind: input.kind } : {}),
      ...(input.capacity !== undefined ? { capacity: input.capacity } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      updatedById: req.authUser!.id,
    },
    include: unitInclude,
  });

  res.status(200).json({ unit });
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
