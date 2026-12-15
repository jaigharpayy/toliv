import { Prisma, Role } from "@prisma/client";
import { Router } from "express";
import {
  OWNER_PERMISSION_KEYS,
  PERMISSIONS,
  isOwnerPermission,
  normalizeOwnerPermissions,
  normalizePermissions,
} from "../auth/permissions.js";
import {
  formatUser,
  hashPassword,
  INVITATION_TTL_MS,
  newInvitationToken,
  publicUserSelect,
  revokeSessions,
  unusablePasswordHash,
} from "../auth/session.js";
import { prisma } from "../db/prisma.js";
import { requireAdmin } from "../middleware/auth.js";
import { HttpError } from "../middleware/error.js";
import {
  createUserSchema,
  inviteCorporateSchema,
  updateUserSchema,
  userQuerySchema,
} from "../schemas/user.schema.js";
import { objectIdSchema } from "../utils/slug.js";

/** Account management. ADMIN only; roles are fixed by the endpoint, never by the request body. */
export const adminUsersRouter = Router();
adminUsersRouter.use(...requireAdmin);

/**
 * Roles visible in User Management. Customers manage their own accounts (registration,
 * profile, password) and are never listed or changed here; their records stay intact.
 */
export const LISTED_ROLES: Role[] = [
  Role.ADMIN,
  Role.COMPANY_STAFF,
  Role.PROPERTY_OWNER,
  Role.CORPORATE_EMPLOYEE,
];

/** Roles an ADMIN may change. ADMIN accounts are read-only here. */
const MANAGEABLE_ROLES: Role[] = [Role.COMPANY_STAFF, Role.PROPERTY_OWNER, Role.CORPORATE_EMPLOYEE];

function assertManageable(role: Role) {
  if (role === Role.CUSTOMER) {
    throw new HttpError(403, "FORBIDDEN", "Customer accounts are managed by the customer");
  }
  if (!MANAGEABLE_ROLES.includes(role)) {
    throw new HttpError(403, "FORBIDDEN", "Administrator accounts cannot be changed here");
  }
}

async function ownedPropertyIds(userIds: string[]) {
  if (userIds.length === 0) return new Map<string, string[]>();
  const rows = await prisma.property.findMany({
    where: { ownerId: { in: userIds } },
    select: { id: true, ownerId: true },
  });
  const map = new Map<string, string[]>();
  for (const row of rows) {
    if (!row.ownerId) continue;
    map.set(row.ownerId, [...(map.get(row.ownerId) ?? []), row.id]);
  }
  return map;
}

async function withProperties(user: ReturnType<typeof formatUser>) {
  if (user.role !== Role.PROPERTY_OWNER) return { ...user, propertyIds: [] as string[] };
  const map = await ownedPropertyIds([user.id]);
  return { ...user, propertyIds: map.get(user.id) ?? [] };
}

/** Replaces the owner's property set: assigns the listed properties and releases the rest. */
async function assignProperties(ownerId: string, propertyIds: string[], actorId: string) {
  const unique = Array.from(new Set(propertyIds));
  if (unique.length > 0) {
    const found = await prisma.property.count({ where: { id: { in: unique } } });
    if (found !== unique.length) {
      throw new HttpError(
        400,
        "INVALID_PROPERTIES",
        "One or more selected properties do not exist",
      );
    }
  }
  await prisma.$transaction([
    prisma.property.updateMany({
      where: { ownerId, id: { notIn: unique } },
      data: { ownerId: null, updatedById: actorId },
    }),
    prisma.property.updateMany({
      where: { id: { in: unique } },
      data: { ownerId, updatedById: actorId },
    }),
  ]);
}

adminUsersRouter.get("/permissions", (_req, res) => {
  res.status(200).json({ permissions: PERMISSIONS });
});

adminUsersRouter.get("/", async (req, res) => {
  const { role, q, status, invitation, page, pageSize } = userQuerySchema.parse(req.query);
  const where: Prisma.UserWhereInput = {
    role: role ? role : { in: LISTED_ROLES },
    ...(q
      ? {
          OR: [
            { email: { contains: q, mode: "insensitive" } },
            { name: { contains: q, mode: "insensitive" } },
            { companyName: { contains: q, mode: "insensitive" } },
          ],
        }
      : {}),
    ...(status ? { isActive: status === "active" } : {}),
    ...(invitation === "pending" ? { invitation: { is: { acceptedAt: null } } } : {}),
    ...(invitation === "accepted" ? { invitation: { is: { acceptedAt: { not: null } } } } : {}),
    ...(invitation === "none" ? { invitation: { is: null } } : {}),
  };
  const [total, rows] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({
      where,
      select: publicUserSelect,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);
  const owners = await ownedPropertyIds(
    rows.filter((r) => r.role === Role.PROPERTY_OWNER).map((r) => r.id),
  );
  res.status(200).json({
    users: rows.map((row) => ({ ...formatUser(row), propertyIds: owners.get(row.id) ?? [] })),
    total,
    page,
    pageSize,
    pages: Math.max(1, Math.ceil(total / pageSize)),
  });
});

adminUsersRouter.post("/", async (req, res) => {
  const input = createUserSchema.parse(req.body);
  const exists = await prisma.user.findUnique({
    where: { email: input.email },
    select: { id: true },
  });
  if (exists) throw new HttpError(409, "EMAIL_IN_USE", "An account with this email already exists");

  const row = await prisma.user.create({
    data: {
      email: input.email,
      role: input.role,
      name: input.name,
      phone: input.phone ?? null,
      passwordHash: await hashPassword(input.password),
      isActive: true,
      permissions: input.role === Role.COMPANY_STAFF ? normalizePermissions(input.permissions) : [],
      tokenVersion: 0,
      createdById: req.authUser!.id,
    },
    select: publicUserSelect,
  });
  if (input.role === Role.PROPERTY_OWNER && input.propertyIds.length > 0) {
    await assignProperties(row.id, input.propertyIds, req.authUser!.id);
  }
  res.status(201).json({ user: await withProperties(formatUser(row)) });
});

adminUsersRouter.post("/invitations", async (req, res) => {
  const input = inviteCorporateSchema.parse(req.body);
  const exists = await prisma.user.findUnique({
    where: { email: input.email },
    select: { id: true },
  });
  if (exists) throw new HttpError(409, "EMAIL_IN_USE", "An account with this email already exists");

  const { token, tokenHash } = newInvitationToken();
  const row = await prisma.user.create({
    data: {
      email: input.email,
      role: Role.CORPORATE_EMPLOYEE,
      name: input.name,
      passwordHash: await unusablePasswordHash(),
      isActive: false,
      permissions: [],
      tokenVersion: 0,
      companyName: input.companyName,
      companyDomain: input.companyDomain,
      invitation: {
        tokenHash,
        expiresAt: new Date(Date.now() + INVITATION_TTL_MS),
        invitedById: req.authUser!.id,
      },
      createdById: req.authUser!.id,
    },
    select: publicUserSelect,
  });
  // The raw token is returned once so the admin can share the link; only its hash is stored.
  res.status(201).json({ user: await withProperties(formatUser(row)), invitationToken: token });
});

adminUsersRouter.post("/:id/invitation", async (req, res) => {
  const id = objectIdSchema.parse(req.params["id"]);
  const existing = await prisma.user.findUnique({
    where: { id },
    select: { role: true, invitation: true },
  });
  if (!existing || existing.role !== Role.CORPORATE_EMPLOYEE) {
    throw new HttpError(404, "NOT_FOUND", "Corporate employee not found");
  }
  if (!existing.invitation || existing.invitation.acceptedAt) {
    throw new HttpError(409, "INVITATION_ACCEPTED", "This invitation was already accepted");
  }
  const { token, tokenHash } = newInvitationToken();
  const row = await prisma.user.update({
    where: { id },
    data: {
      invitation: {
        set: {
          tokenHash,
          expiresAt: new Date(Date.now() + INVITATION_TTL_MS),
          invitedById: req.authUser!.id,
        },
      },
    },
    select: publicUserSelect,
  });
  res.status(200).json({ user: await withProperties(formatUser(row)), invitationToken: token });
});

adminUsersRouter.patch("/:id", async (req, res) => {
  const id = objectIdSchema.parse(req.params["id"]);
  const input = updateUserSchema.parse(req.body);

  const existing = await prisma.user.findUnique({
    where: { id },
    select: { id: true, role: true, invitation: { select: { acceptedAt: true } } },
  });
  if (!existing) throw new HttpError(404, "NOT_FOUND", "Account not found");
  assertManageable(existing.role);
  if (
    input.permissions !== undefined &&
    existing.role !== Role.COMPANY_STAFF &&
    existing.role !== Role.PROPERTY_OWNER
  ) {
    throw new HttpError(
      400,
      "INVALID_FIELD",
      "Only company staff and property owners can hold permissions",
    );
  }
  if (input.permissions !== undefined && existing.role === Role.PROPERTY_OWNER) {
    // Owners hold only owner-portal read grants, scoped to their own properties.
    const unsupported = input.permissions.filter((p) => !isOwnerPermission(p));
    if (unsupported.length) {
      throw new HttpError(
        400,
        "INVALID_FIELD",
        `Property owners can only hold: ${OWNER_PERMISSION_KEYS.join(", ")}`,
      );
    }
    if (!input.permissions.length) {
      throw new HttpError(
        400,
        "INVALID_FIELD",
        "Keep at least one owner permission; deactivate the account to remove all access",
      );
    }
  }
  if (input.propertyIds !== undefined && existing.role !== Role.PROPERTY_OWNER) {
    throw new HttpError(400, "INVALID_FIELD", "Only property owners can be assigned properties");
  }
  const pendingInvite = Boolean(existing.invitation && !existing.invitation.acceptedAt);
  if (pendingInvite && (input.isActive === true || input.password !== undefined)) {
    throw new HttpError(409, "INVITATION_PENDING", "The employee must accept the invitation first");
  }

  if (input.propertyIds !== undefined) {
    await assignProperties(id, input.propertyIds, req.authUser!.id);
  }

  const row = await prisma.user.update({
    where: { id },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.phone !== undefined ? { phone: input.phone } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      ...(input.password !== undefined ? { passwordHash: await hashPassword(input.password) } : {}),
      ...(input.permissions !== undefined
        ? {
            permissions:
              existing.role === Role.PROPERTY_OWNER
                ? normalizeOwnerPermissions(input.permissions)
                : normalizePermissions(input.permissions),
          }
        : {}),
    },
    select: publicUserSelect,
  });

  // Deactivation and password resets end existing sessions immediately.
  if (input.isActive === false || input.password !== undefined) {
    await revokeSessions(id);
  }

  res.status(200).json({ user: await withProperties(formatUser(row)) });
});

adminUsersRouter.post("/:id/revoke-sessions", async (req, res) => {
  const id = objectIdSchema.parse(req.params["id"]);
  const existing = await prisma.user.findUnique({ where: { id }, select: { role: true } });
  if (!existing) throw new HttpError(404, "NOT_FOUND", "Account not found");
  assertManageable(existing.role);
  await revokeSessions(id);
  res.status(200).json({ ok: true });
});
