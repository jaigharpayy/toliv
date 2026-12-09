import { Role } from "@prisma/client";
import { Router } from "express";
import { prisma } from "../db/prisma.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { HttpError } from "../middleware/error.js";
import { objectIdSchema } from "../utils/slug.js";
import { formatProperty, propertyInclude } from "./properties.routes.js";

/** Property-owner portal API. Every query is scoped to properties assigned to the caller. */
export const ownerRouter = Router();
ownerRouter.use(requireAuth, requireRole(Role.PROPERTY_OWNER));

ownerRouter.get("/properties", async (req, res) => {
  const rows = await prisma.property.findMany({
    where: { ownerId: req.authUser!.id, archived: false },
    include: propertyInclude,
    orderBy: { name: "asc" },
  });
  res.status(200).json({ properties: rows.map((row) => formatProperty(row, false)) });
});

ownerRouter.get("/properties/:id", async (req, res) => {
  const id = objectIdSchema.parse(req.params["id"]);
  const row = await prisma.property.findFirst({
    where: { id, ownerId: req.authUser!.id, archived: false },
    include: propertyInclude,
  });
  // Another owner's property is indistinguishable from a missing one.
  if (!row) throw new HttpError(404, "NOT_FOUND", "Property not found");
  res.status(200).json({ property: formatProperty(row, false) });
});
