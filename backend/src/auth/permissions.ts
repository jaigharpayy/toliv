import { Role } from "@prisma/client";

/**
 * Action-level permissions that an ADMIN can grant to COMPANY_STAFF accounts.
 * ADMIN implicitly holds every permission; other roles hold none.
 * Keys follow `<resource>.<read|write>` so routers can derive them from the HTTP method.
 */
export const PERMISSIONS = [
  { key: "properties.read", label: "View properties", group: "Properties" },
  { key: "properties.write", label: "Create and edit properties", group: "Properties" },
  { key: "amenities.read", label: "View amenities", group: "Amenities" },
  { key: "amenities.write", label: "Create and edit amenities", group: "Amenities" },
  { key: "units.read", label: "View rooms and beds", group: "Units" },
  { key: "units.write", label: "Create and edit rooms and beds", group: "Units" },
  { key: "inventory.read", label: "View inventory calendar", group: "Inventory" },
  { key: "inventory.write", label: "Manage inventory blocks", group: "Inventory" },
  { key: "enquiries.read", label: "View enquiries", group: "Enquiries" },
  { key: "enquiries.write", label: "Create and edit enquiries", group: "Enquiries" },
  { key: "owner-enquiries.read", label: "View owner enquiries", group: "Owner enquiries" },
  { key: "owner-enquiries.write", label: "Manage owner enquiries", group: "Owner enquiries" },
  { key: "quotes.read", label: "View quotations", group: "Quotations" },
  { key: "quotes.write", label: "Create and manage quotations", group: "Quotations" },
  { key: "bookings.read", label: "View bookings", group: "Bookings" },
  { key: "bookings.write", label: "Create and manage bookings", group: "Bookings" },
  { key: "invoices.read", label: "View invoices and payments", group: "Finance" },
  { key: "invoices.write", label: "Create invoices and record payments", group: "Finance" },
] as const;

export type Permission = (typeof PERMISSIONS)[number]["key"];
export type PermissionResource = Permission extends `${infer R}.${string}` ? R : never;

export const PERMISSION_KEYS = PERMISSIONS.map((p) => p.key) as Permission[];

export function isPermission(value: string): value is Permission {
  return (PERMISSION_KEYS as string[]).includes(value);
}

/** Keeps only known permissions, de-duplicated; a write grant implies its read grant. */
export function normalizePermissions(values: readonly string[]): Permission[] {
  const set = new Set<Permission>();
  for (const value of values) {
    if (!isPermission(value)) continue;
    set.add(value);
    if (value.endsWith(".write")) set.add(value.replace(/\.write$/, ".read") as Permission);
    // The property editor needs the amenity list to link amenities.
    if (value === "properties.write") set.add("amenities.read");
  }
  return PERMISSION_KEYS.filter((key) => set.has(key));
}

/**
 * Permissions a PROPERTY_OWNER may hold. They gate the owner portal routes only, which are
 * always filtered to the owner's own properties; they never grant any /api/admin access.
 * The owner portal is read-only, so no write key is supported.
 */
export const OWNER_PERMISSION_KEYS = [
  "properties.read",
  "inventory.read",
  "bookings.read",
  "invoices.read",
] as const satisfies readonly Permission[];
export type OwnerPermission = (typeof OWNER_PERMISSION_KEYS)[number];

export function isOwnerPermission(value: string): value is OwnerPermission {
  return (OWNER_PERMISSION_KEYS as readonly string[]).includes(value);
}

/**
 * Owner grants, de-duplicated in canonical order. The availability view lists the owner's
 * properties, so inventory.read implies properties.read.
 */
export function normalizeOwnerPermissions(values: readonly string[]): OwnerPermission[] {
  const set = new Set<string>();
  for (const value of values) {
    if (!isOwnerPermission(value)) continue;
    set.add(value);
    if (value === "inventory.read") set.add("properties.read");
  }
  return OWNER_PERMISSION_KEYS.filter((key) => set.has(key));
}

/**
 * An owner with no stored grants keeps the full owner portal (the behaviour before owner
 * permissions existed), so existing accounts are unaffected. Saving requires at least one
 * grant; to remove all access, deactivate the account.
 */
export function ownerEffectivePermissions(stored: readonly string[]): OwnerPermission[] {
  const normalized = normalizeOwnerPermissions(stored);
  return normalized.length ? normalized : [...OWNER_PERMISSION_KEYS];
}

export function hasPermission(
  user: { role: Role; permissions: readonly string[] },
  permission: Permission,
): boolean {
  if (user.role === Role.ADMIN) return true;
  if (user.role !== Role.COMPANY_STAFF) return false;
  return user.permissions.includes(permission);
}

/** Effective permission list reported to clients. */
export function effectivePermissions(user: {
  role: Role;
  permissions: readonly string[];
}): Permission[] {
  if (user.role === Role.ADMIN) return [...PERMISSION_KEYS];
  if (user.role === Role.COMPANY_STAFF) return normalizePermissions(user.permissions);
  if (user.role === Role.PROPERTY_OWNER) return ownerEffectivePermissions(user.permissions);
  return [];
}

/** Sign-in portals; each accepts exactly one role. */
export const PORTAL_ROLES = {
  admin: Role.ADMIN,
  staff: Role.COMPANY_STAFF,
  owner: Role.PROPERTY_OWNER,
  customer: Role.CUSTOMER,
  corporate: Role.CORPORATE_EMPLOYEE,
} as const;

export type Portal = keyof typeof PORTAL_ROLES;

export const ROLE_PORTAL: Record<Role, Portal> = {
  ADMIN: "admin",
  COMPANY_STAFF: "staff",
  PROPERTY_OWNER: "owner",
  CUSTOMER: "customer",
  CORPORATE_EMPLOYEE: "corporate",
};
