import { OwnerEnquiryStatus, Prisma } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db/prisma.js";
import { requireAdmin, requireOperations } from "../middleware/auth.js";
import { HttpError } from "../middleware/error.js";
import { authRateLimiter } from "../auth/session.js";
import { objectIdSchema } from "../utils/slug.js";
import {
  ownerEnquiryQuerySchema,
  ownerEnquirySubmissionSchema,
  ownerEnquiryUpdateSchema,
} from "../schemas/owner-enquiry.schema.js";

const publicSelect = { id: true, status: true, createdAt: true } satisfies Prisma.OwnerEnquirySelect;
function normalizedSubmission(input: z.infer<typeof ownerEnquirySubmissionSchema>) {
  return {
    spaceType: input.spaceType,
    locality: input.locality.trim(),
    capacity: input.capacity,
    nightlyRatePaise: input.nightlyRatePaise ?? null,
    ownerName: input.ownerName.trim(),
    ownerPhone: input.ownerPhone.replace(/[^0-9+]/g, ""),
    notes: input.notes?.trim() || null,
  };
}

function sameSubmission(existing: Prisma.OwnerEnquiryGetPayload<{}>, input: z.infer<typeof ownerEnquirySubmissionSchema>) {
  const next = normalizedSubmission(input);
  return existing.spaceType === next.spaceType && existing.locality === next.locality && existing.capacity === next.capacity && existing.nightlyRatePaise === next.nightlyRatePaise && existing.ownerName === next.ownerName && existing.ownerPhone === next.ownerPhone && existing.notes === next.notes;
}

export const publicOwnerEnquiriesRouter = Router();
publicOwnerEnquiriesRouter.post("/", authRateLimiter(20, "Too many requests. Try again later."), async (req, res) => {
  const input = ownerEnquirySubmissionSchema.parse(req.body);
  const normalized = normalizedSubmission(input);
  const replay = await prisma.ownerEnquiry.findUnique({ where: { submissionKey: input.submissionKey } });
  if (replay) {
    if (!sameSubmission(replay, input)) throw new HttpError(409, "DUPLICATE_KEY", "Submission key already used");
    res.status(200).json({ ownerEnquiry: { id: replay.id, status: replay.status, createdAt: replay.createdAt }, duplicate: true });
    return;
  }
  try {
    const ownerEnquiry = await prisma.ownerEnquiry.create({
      data: { submissionKey: input.submissionKey, ...normalized },
      select: publicSelect,
    });
    res.status(201).json({ ownerEnquiry, duplicate: false });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      const original = await prisma.ownerEnquiry.findUnique({ where: { submissionKey: input.submissionKey } });
      if (original && sameSubmission(original, input)) { res.status(200).json({ ownerEnquiry: { id: original.id, status: original.status, createdAt: original.createdAt }, duplicate: true }); return; }
      if (original) throw new HttpError(409, "DUPLICATE_KEY", "Submission key already used");
    }
    throw err;
  }
});

export const adminOwnerEnquiriesRouter = Router();
adminOwnerEnquiriesRouter.use(...requireOperations("owner-enquiries"));
adminOwnerEnquiriesRouter.get("/assignees", ...requireAdmin, async (_req, res) => {
  const assignees = await prisma.user.findMany({
    where: { role: "COMPANY_STAFF", isActive: true },
    select: { id: true, name: true, email: true },
    orderBy: [{ name: "asc" }, { email: "asc" }],
  });
  res.json({ assignees });
});
adminOwnerEnquiriesRouter.get("/", async (req, res) => {
  const actor = req.authUser!;
  const filters = ownerEnquiryQuerySchema.parse(req.query);
  const where: Prisma.OwnerEnquiryWhereInput = {
    ...(actor.role === "COMPANY_STAFF" ? { assignedToId: actor.id } : {}),
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.q ? { OR: [
      { ownerName: { contains: filters.q, mode: "insensitive" } },
      { ownerPhone: { contains: filters.q, mode: "insensitive" } },
      { locality: { contains: filters.q, mode: "insensitive" } },
      { id: filters.q },
    ] } : {}),
  };
  const [total, ownerEnquiries] = await Promise.all([
    prisma.ownerEnquiry.count({ where }),
    prisma.ownerEnquiry.findMany({ where, orderBy: { createdAt: "desc" }, skip: (filters.page - 1) * filters.pageSize, take: filters.pageSize }),
  ]);
  res.json({ ownerEnquiries, total, page: filters.page, pages: Math.ceil(total / filters.pageSize), pageSize: filters.pageSize });
});
adminOwnerEnquiriesRouter.get("/:id", async (req, res) => {
  const actor = req.authUser!;
  const id = objectIdSchema.parse(req.params["id"]);
  const ownerEnquiry = await prisma.ownerEnquiry.findFirst({
    where: { id, ...(actor.role === "COMPANY_STAFF" ? { assignedToId: actor.id } : {}) },
  });
  if (!ownerEnquiry) throw new HttpError(404, "NOT_FOUND", "Owner enquiry not found");
  res.json({ ownerEnquiry });
});
adminOwnerEnquiriesRouter.patch("/:id", async (req, res) => {
  const actor = req.authUser!;
  const id = objectIdSchema.parse(req.params["id"]);
  const input = ownerEnquiryUpdateSchema.parse(req.body);
  if (actor.role === "COMPANY_STAFF" && input.assignedToId !== undefined) {
    throw new HttpError(403, "FORBIDDEN", "Only administrators can assign owner enquiries");
  }
  const existing = await prisma.ownerEnquiry.findFirst({
    where: { id, ...(actor.role === "COMPANY_STAFF" ? { assignedToId: actor.id } : {}) },
  });
  if (!existing) throw new HttpError(404, "NOT_FOUND", "Owner enquiry not found");
  if (input.assignedToId !== undefined) {
    if (input.assignedToId) {
      const assignee = await prisma.user.findFirst({
        where: { id: input.assignedToId, role: "COMPANY_STAFF", isActive: true },
        select: { id: true },
      });
      if (!assignee) throw new HttpError(400, "INVALID_ASSIGNEE", "Assignee must be an active company staff user");
    }
  }
  if (input.expectedUpdatedAt && new Date(input.expectedUpdatedAt).getTime() !== existing.updatedAt.getTime()) {
    throw new HttpError(409, "STALE_ENQUIRY", "This owner enquiry was changed by someone else. Reload and try again.");
  }
  const updated = await prisma.ownerEnquiry.updateMany({
    where: { id, ...(actor.role === "COMPANY_STAFF" ? { assignedToId: actor.id } : {}), ...(input.expectedUpdatedAt ? { updatedAt: existing.updatedAt } : {}) },
    data: {
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(input.assignedToId !== undefined ? { assignedToId: input.assignedToId } : {}),
    },
  });
  if (updated.count !== 1) throw new HttpError(409, "STALE_ENQUIRY", "This owner enquiry was changed by someone else. Reload and try again.");
  res.json({ ownerEnquiry: await prisma.ownerEnquiry.findUnique({ where: { id } }) });
});
