import { Router } from "express";
import { prisma } from "../db/prisma.js";
import { requireOperations } from "../middleware/auth.js";
import { HttpError } from "../middleware/error.js";
import { createAmenitySchema, updateAmenitySchema } from "../schemas/amenity.schema.js";
import { objectIdSchema } from "../utils/slug.js";

export const publicAmenitiesRouter = Router();
export const adminAmenitiesRouter = Router();

publicAmenitiesRouter.get("/", async (_req, res) => {
  const amenities = await prisma.amenity.findMany({
    where: { isActive: true },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
    },
  });

  res.status(200).json({ amenities });
});

adminAmenitiesRouter.use(...requireOperations("amenities"));

adminAmenitiesRouter.get("/", async (_req, res) => {
  const amenities = await prisma.amenity.findMany({
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      isActive: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  res.status(200).json({ amenities });
});

adminAmenitiesRouter.post("/", async (req, res) => {
  const input = createAmenitySchema.parse(req.body);

  const amenity = await prisma.amenity.create({
    data: {
      name: input.name,
      isActive: input.isActive,
    },
    select: {
      id: true,
      name: true,
      isActive: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  res.status(201).json({ amenity });
});

adminAmenitiesRouter.patch("/:id", async (req, res) => {
  const id = objectIdSchema.parse(req.params["id"]);
  const input = updateAmenitySchema.parse(req.body);

  const existing = await prisma.amenity.findUnique({ where: { id }, select: { id: true } });
  if (!existing) {
    throw new HttpError(404, "NOT_FOUND", "Amenity not found");
  }

  const amenity = await prisma.amenity.update({
    where: { id },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
    },
    select: {
      id: true,
      name: true,
      isActive: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  res.status(200).json({ amenity });
});
