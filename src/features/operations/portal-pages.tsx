import { useQuery } from "@tanstack/react-query";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { fetchSession } from "@/features/auth/api";
import { useSessionUser } from "@/features/auth/session";
import { OwnerAccessGuard } from "@/features/portals/owner";
import { BookingsPage } from "./bookings-page";
import { EnquiriesManager } from "./enquiries-page";
import { ActualInvoicesPage } from "./invoices-page";
import { QuotesPage } from "./quotes-page";
import { InventoryManager } from "./inventory-page";
import { OwnerEnquiriesPage } from "@/features/admin/owner-enquiries-page";

/** Admin: full inventory access including permanent deletion. */
export function AdminInventoryPage() {
  return <InventoryManager scope="admin" canEditUnits canEditInventory canDeleteUnits />;
}

/** Admin: full enquiry access. The signed-in id powers the “Me” assignee filter. */
export function AdminEnquiriesPage() {
  const session = useQuery({ queryKey: ["session"], queryFn: fetchSession });
  const id = session.data?.status === "authenticated" ? session.data.user.id : "";
  return <EnquiriesManager canWrite currentUserId={id} quotePath="/admin/quotes" />;
}

function NoAccess({ title, permission }: { title: string; permission: string }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">
          <h1>{title}</h1>
        </CardTitle>
        <CardDescription>Ask an administrator to grant “{permission}”.</CardDescription>
      </CardHeader>
    </Card>
  );
}

/** Staff: what they can see and change follows their assigned permissions. */
export function StaffInventoryPage() {
  const { user } = useSessionUser();
  const can = (p: string) => user.permissions.includes(p);
  if (!can("inventory.read")) {
    return <NoAccess title="No access to inventory" permission="View inventory calendar" />;
  }
  return (
    <InventoryManager
      scope="admin"
      canEditUnits={can("units.write")}
      canEditInventory={can("inventory.write")}
      canDeleteUnits={can("units.write")}
    />
  );
}

export function StaffEnquiriesPage() {
  const { user } = useSessionUser();
  if (!user.permissions.includes("enquiries.read")) {
    return <NoAccess title="No access to enquiries" permission="View enquiries" />;
  }
  return (
    <EnquiriesManager
      canWrite={user.permissions.includes("enquiries.write")}
      currentUserId={user.id}
      {...(user.permissions.includes("quotes.write") ? { quotePath: "/staff/quotes" } : {})}
    />
  );
}

export function StaffOwnerEnquiriesPage() {
  const { user } = useSessionUser();
  if (!user.permissions.includes("owner-enquiries.read")) {
    return <NoAccess title="No access to owner enquiries" permission="View owner enquiries" />;
  }
  return (
    <OwnerEnquiriesPage
      canWrite={user.permissions.includes("owner-enquiries.write")}
      canAssign={false}
      currentUserLabel={user.name || user.email}
    />
  );
}

/** Owners: read-only rooms and availability for their own properties. */
export function OwnerInventoryPage() {
  return (
    <OwnerAccessGuard permission="inventory.read" title="Rooms & availability">
      <InventoryManager scope="owner" canEditUnits={false} canEditInventory={false} />
    </OwnerAccessGuard>
  );
}

/** Staff direct-URL guards: the page only renders with the matching read permission. */
export function StaffQuotesPage() {
  const { user } = useSessionUser();
  if (!user.permissions.includes("quotes.read")) {
    return <NoAccess title="No access to quotations" permission="View quotations" />;
  }
  return <QuotesPage />;
}

export function StaffBookingsPage() {
  const { user } = useSessionUser();
  if (!user.permissions.includes("bookings.read")) {
    return <NoAccess title="No access to bookings" permission="View bookings" />;
  }
  return <BookingsPage />;
}

export function StaffInvoicesPage() {
  const { user } = useSessionUser();
  if (!user.permissions.includes("invoices.read")) {
    return <NoAccess title="No access to finance" permission="View invoices and payments" />;
  }
  return <ActualInvoicesPage />;
}
