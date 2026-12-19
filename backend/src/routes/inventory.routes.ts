import { UnitBlockState } from "@prisma/client";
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
  validateBlockQuantity,
} from "../schemas/unit.schema.js";
import { assertRangeFits, loadInventory, withUnitLock } from "../services/inventory.js";
import { todayIso } from "../utils/dates.js";
import { objectIdSchema } from "../utils/slug.js";

export const adminInventoryRouter = Router();
adminInventoryRouter.use(...requireOperations("inventory"));

adminInventoryRouter.get("/", async (req, res) => {
  const query = inventoryQuerySchema.parse(req.query);
  const inventory = await loadInventory(
    {
      ...(query.propertyId ? { propertyId: query.propertyId } : {}),
      ...(query.unitId ? { id: query.unitId } : {}),
    },
    query.from ?? todayIso(),
    query.days,
  );
  res.status(200).json(inventory);
});

adminInventoryRouter.get("/blocks", async (req, res) => {
  const unitIdRaw = req.query["unitId"];
  const includeArchived = req.query["includeArchived"] === "true";
  const unitId =
    typeof unitIdRaw === "string" && unitIdRaw ? objectIdSchema.parse(unitIdRaw) : undefined;

  const blocks = await prisma.unitBlock.findMany({
    where: {
      ...(unitId ? { unitId } : {}),
      ...(includeArchived ? {} : { archived: false }),
    },
    include: {
      unit: { select: { id: true, name: true, propertyId: true, capacity: true } },
    },
    orderBy: { from: "asc" },
  });

  // Attribute each block to staff for the history view. Archiving records the acting user in
  // updatedById, so for archived blocks that user is reported as the one who unblocked it.
  const userIds = [
    ...new Set(blocks.flatMap((b) => [b.createdById, b.updatedById]).filter(Boolean)),
  ] as string[];
  const users = userIds.length
    ? await prisma.user.findMany({
        where: { id: { in: userIds } },
        select: { id: true, name: true, email: true },
      })
    : [];
  const byId = new Map(users.map((u) => [u.id, u]));
  res.status(200).json({
    blocks: blocks.map((b) => ({
      ...b,
      createdBy: byId.get(b.createdById) ?? null,
      unblockedBy: b.archived && b.updatedById ? (byId.get(b.updatedById) ?? null) : null,
      unblockedAt: b.archived ? b.updatedAt : null,
    })),
  });
});

adminInventoryRouter.post("/blocks", async (req, res) => {
  const input = createUnitBlockSchema.parse(req.body);

  const block = await withUnitLock(
    input.unitId,
    async (tx, unit) => {
      if (unit.archived) {
        throw new HttpError(400, "INVALID_UNIT", "Select an active, non-archived unit");
      }
      await assertRangeFits(tx, unit, input);
      return tx.unitBlock.create({
        data: {
          unitId: input.unitId,
          state: input.state,
          from: input.from,
          to: input.to,
          blockedQuantity: input.blockedQuantity,
          reason: input.reason,
          createdById: req.authUser!.id,
        },
      });
    },
    input.expectedRevision,
  ).catch((err: unknown) => {
    if (err instanceof HttpError && err.code === "NOT_FOUND") {
      throw new HttpError(400, "INVALID_UNIT", "Select an active, non-archived unit");
    }
    throw err;
  });

  res.status(201).json({ block });
});

async function findBlock(id: string) {
  const existing = await prisma.unitBlock.findUnique({ where: { id } });
  if (!existing) throw new HttpError(404, "NOT_FOUND", "Unit block not found");
  return existing;
}

adminInventoryRouter.patch("/blocks/:id", async (req, res) => {
  const id = objectIdSchema.parse(req.params["id"]);
  const input = updateUnitBlockSchema.parse(req.body);
  const existing = await findBlock(id);
  if (existing.state !== UnitBlockState.BLOCKED) {
    // Legacy "confirmed available" records no longer affect availability; they can only be removed.
    throw new HttpError(
      409,
      "LEGACY_RECORD",
      "This legacy availability record can only be removed",
    );
  }

  const next = {
    from: input.from ?? existing.from,
    to: input.to ?? existing.to,
    blockedQuantity: input.blockedQuantity ?? existing.blockedQuantity,
  };
  const check = z
    .object({ from: z.string(), to: z.string(), blockedQuantity: z.number() })
    .superRefine((d, ctx) => {
      validateBlockDates(d.from, d.to, ctx);
      validateBlockQuantity(d.blockedQuantity, ctx);
    })
    .safeParse(next);
  if (!check.success) throw check.error;

  const block = await withUnitLock(
    existing.unitId,
    async (tx, unit) => {
      const current = await tx.unitBlock.findUnique({ where: { id } });
      if (!current) throw new HttpError(404, "NOT_FOUND", "Unit block not found");
      if (!current.archived) await assertRangeFits(tx, unit, next, id);
      return tx.unitBlock.update({
        where: { id },
        data: {
          from: next.from,
          to: next.to,
          blockedQuantity: next.blockedQuantity,
          ...(input.reason !== undefined ? { reason: input.reason } : {}),
          updatedById: req.authUser!.id,
        },
      });
    },
    input.expectedRevision,
  );

  res.status(200).json({ block });
});

adminInventoryRouter.patch("/blocks/:id/archive", async (req, res) => {
  const id = objectIdSchema.parse(req.params["id"]);
  const { archived } = archiveUnitSchema.parse(req.body);
  const existing = await findBlock(id);

  const block = await withUnitLock(existing.unitId, async (tx, unit) => {
    const current = await tx.unitBlock.findUnique({ where: { id } });
    if (!current) throw new HttpError(404, "NOT_FOUND", "Unit block not found");
    // Restoring a range must still fit alongside everything created since it was archived.
    if (!archived && current.archived && current.state === UnitBlockState.BLOCKED) {
      await assertRangeFits(tx, unit, current, id);
    }
    return tx.unitBlock.update({
      where: { id },
      data: { archived, updatedById: req.authUser!.id },
    });
  });

  res.status(200).json({ block });
});
