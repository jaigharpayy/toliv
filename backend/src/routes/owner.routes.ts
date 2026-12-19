import { Role } from "@prisma/client";
import { Router } from "express";
import { prisma } from "../db/prisma.js";
import { requireAuth, requireOwnerPermission, requireRole } from "../middleware/auth.js";
import { HttpError } from "../middleware/error.js";
import { inventoryQuerySchema } from "../schemas/unit.schema.js";
import { loadInventory } from "../services/inventory.js";
import { todayIso } from "../utils/dates.js";
import { objectIdSchema } from "../utils/slug.js";
import {
  formatListProperty,
  formatProperty,
  listOmit,
  propertyInclude,
} from "./properties.routes.js";

/** Property-owner portal API. Every query is scoped to properties assigned to the caller. */
export const ownerRouter = Router();
ownerRouter.use(requireAuth, requireRole(Role.PROPERTY_OWNER));

ownerRouter.get("/properties", requireOwnerPermission("properties.read"), async (req, res) => {
  const rows = await prisma.property.findMany({
    where: { ownerId: req.authUser!.id, archived: false },
    include: propertyInclude,
    // The owner list shows only the cover, so it sends the thumbnail instead of full photos.
    omit: listOmit,
    orderBy: { name: "asc" },
  });
  res.status(200).json({ properties: rows.map((row) => formatListProperty(row, true)) });
});

ownerRouter.get("/properties/:id", requireOwnerPermission("properties.read"), async (req, res) => {
  const id = objectIdSchema.parse(req.params["id"]);
  const row = await prisma.property.findFirst({
    where: { id, ownerId: req.authUser!.id, archived: false },
    include: propertyInclude,
  });
  // Another owner's property is indistinguishable from a missing one.
  if (!row) throw new HttpError(404, "NOT_FOUND", "Property not found");
  res.status(200).json({ property: formatProperty(row, false) });
});

/** Read-only room/bed configuration and calendar for the owner's own properties. */
ownerRouter.get("/inventory", requireOwnerPermission("inventory.read"), async (req, res) => {
  const query = inventoryQuerySchema.parse(req.query);
  const inventory = await loadInventory(
    {
      property: { ownerId: req.authUser!.id, archived: false },
      ...(query.propertyId ? { propertyId: query.propertyId } : {}),
      ...(query.unitId ? { id: query.unitId } : {}),
    },
    query.from ?? todayIso(),
    query.days,
  );
  // Block reasons are internal operations notes; owners see quantities and states only.
  res.status(200).json({
    ...inventory,
    units: inventory.units.map(({ blocks: _blocks, ...unit }) => unit),
  });
});
