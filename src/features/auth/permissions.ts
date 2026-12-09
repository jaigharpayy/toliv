/** Labels for the server's permission keys (backend/src/auth/permissions.ts is authoritative). */
export const PERMISSION_LABELS: Record<string, { label: string; group: string }> = {
  "properties.read": { label: "View properties", group: "Properties" },
  "properties.write": { label: "Create and edit properties", group: "Properties" },
  "amenities.read": { label: "View amenities", group: "Amenities" },
  "amenities.write": { label: "Create and edit amenities", group: "Amenities" },
  "units.read": { label: "View rooms and beds", group: "Units" },
  "units.write": { label: "Create and edit rooms and beds", group: "Units" },
  "inventory.read": { label: "View inventory calendar", group: "Inventory" },
  "inventory.write": { label: "Manage inventory blocks", group: "Inventory" },
  "enquiries.read": { label: "View enquiries", group: "Enquiries" },
  "enquiries.write": { label: "Create and edit enquiries", group: "Enquiries" },
};

export function permissionLabel(key: string) {
  return PERMISSION_LABELS[key]?.label ?? key;
}
