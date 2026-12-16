import { Link } from "@tanstack/react-router";
import {
  Building2,
  BriefcaseBusiness,
  CalendarDays,
  BedDouble,
  FileCheckCorner,
  Inbox,
  FileText,
  IndianRupee,
  LayoutDashboard,
  Sparkles,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PropertiesPage } from "@/features/admin/properties-page";
import { PortalHeading, PortalLayout, type PortalNavItem } from "@/features/auth/portal-layout";
import { ProfilePanel } from "@/features/auth/profile-panel";
import { PERMISSION_LABELS, permissionLabel } from "@/features/auth/permissions";
import { useSessionUser } from "@/features/auth/session";

const permissionIcons = {
  Properties: Building2,
  Amenities: Sparkles,
  Units: BedDouble,
  Inventory: CalendarDays,
  Enquiries: Inbox,
  "Owner enquiries": BriefcaseBusiness,
  Quotations: FileCheckCorner,
  Bookings: CalendarDays,
  Finance: IndianRupee,
} as const;

const staffNav: PortalNavItem[] = [
  { to: "/staff", label: "Overview", icon: LayoutDashboard, exact: true },
  { to: "/staff/owner-enquiries", label: "Owner Enquiries", icon: Inbox, permission: "owner-enquiries.read" },
  { to: "/staff/properties", label: "Properties", icon: Building2, permission: "properties.read" },
  { to: "/staff/inventory", label: "Inventory", icon: CalendarDays, permission: "inventory.read" },
  { to: "/staff/enquiries", label: "Enquiries", icon: Inbox, permission: "enquiries.read" },
  { to: "/staff/quotes", label: "Quotations", icon: FileText, permission: "quotes.read" },
  { to: "/staff/bookings", label: "Bookings", icon: CalendarDays, permission: "bookings.read" },
  { to: "/staff/invoices", label: "Finance", icon: FileText, permission: "invoices.read" },
  { to: "/staff/profile", label: "Profile", icon: UserRound },
];

export function StaffLayout() {
  return <PortalLayout portal="staff" nav={staffNav} wide />;
}

export function StaffOverviewPage() {
  const { user } = useSessionUser();
  const groups = Array.from(
    new Set(user.permissions.map((p) => PERMISSION_LABELS[p]?.group ?? "Other")),
  );
  return (
    <>
      <PortalHeading
        title={`Welcome${user.name ? `, ${user.name}` : ""}`}
        description="Your access is set by a TOLIV administrator. Ask them if you need more."
      />
      <Card className="staff-permissions-card">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <ShieldCheck className="h-5 w-5 text-primary" />
              <h2>Your permissions</h2>
            </CardTitle>
            <CardDescription>
              {user.permissions.length
                ? `${user.permissions.length} permission${user.permissions.length === 1 ? "" : "s"} across ${groups.join(", ")}.`
                : "No permissions have been granted yet."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {user.permissions.length ? (
              <ul className="staff-permissions-grid">
                {user.permissions.map((p) => {
                  const group = PERMISSION_LABELS[p]?.group ?? "Other";
                  const Icon = permissionIcons[group as keyof typeof permissionIcons] ?? ShieldCheck;
                  return (
                    <li key={p} className="staff-permission-item">
                      <Icon className="staff-permission-icon" aria-hidden />
                      <span className="staff-permission-label">{permissionLabel(p)}</span>
                      <code>{p}</code>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">
                An administrator can grant access from the Users page in the admin console.
              </p>
            )}
          </CardContent>
        </Card>
    </>
  );
}

export function StaffPropertiesPage() {
  const { user } = useSessionUser();
  if (!user.permissions.includes("properties.read")) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">
            <h1>No access to properties</h1>
          </CardTitle>
          <CardDescription>Ask an administrator to grant “View properties”.</CardDescription>
        </CardHeader>
      </Card>
    );
  }
  return (
    <div className="ops-main">
      <PropertiesPage
        canWrite={user.permissions.includes("properties.write")}
        canManageAmenities={user.permissions.includes("amenities.write")}
        canAssignOwner={user.permissions.includes("properties.write")}
      />
    </div>
  );
}
/*
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">
                An administrator can grant access from the Users page in the admin console.
              </p>
            )}
          </CardContent>
        </Card>
        <Card className="staff-workspaces-card">
          <CardHeader>
            <CardTitle className="text-lg">
              <h2>Workspaces</h2>
            </CardTitle>
            <CardDescription>Areas you can open with your current permissions.</CardDescription>
          </CardHeader>
          <CardContent className="staff-workspaces-grid">
            {user.permissions.includes("properties.read") && (
              <Button asChild>
                <Link to="/staff/properties">
                  <Building2 className="h-4 w-4" />
                  Properties
                </Link>
              </Button>
            )}
            {user.permissions.includes("inventory.read") && (
              <Button asChild variant="outline">
                <Link to="/staff/inventory">
                  <CalendarDays className="h-4 w-4" />
                  Inventory
                </Link>
              </Button>
            )}
            {user.permissions.includes("owner-enquiries.read") && <Button asChild variant="outline"><Link to="/staff/owner-enquiries"><Inbox className="h-4 w-4" />Owner Enquiries</Link></Button>}
            {user.permissions.includes("quotes.read") && <Button asChild variant="outline"><Link to="/staff/quotes"><FileText className="h-4 w-4" />Quotations</Link></Button>}
            {user.permissions.includes("bookings.read") && <Button asChild variant="outline"><Link to="/staff/bookings"><CalendarDays className="h-4 w-4" />Bookings</Link></Button>}
            {user.permissions.includes("invoices.read") && <Button asChild variant="outline"><Link to="/staff/invoices"><FileText className="h-4 w-4" />Finance</Link></Button>}
            {user.permissions.includes("enquiries.read") && (
              <Button asChild variant="outline">
                <Link to="/staff/enquiries">
                  <Inbox className="h-4 w-4" />
                  Enquiries
                </Link>
              </Button>
            )}
            {!["properties.read", "inventory.read", "enquiries.read"].some((p) =>
              user.permissions.includes(p),
            ) && !["owner-enquiries.read", "quotes.read", "bookings.read", "invoices.read"].some((p) => user.permissions.includes(p)) && (
              <p className="text-sm text-muted-foreground">No workspace is available to you yet.</p>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}

export function StaffPropertiesPage() {
  const { user } = useSessionUser();
  if (!user.permissions.includes("properties.read")) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">
            <h1>No access to properties</h1>
          </CardTitle>
          <CardDescription>Ask an administrator to grant “View properties”.</CardDescription>
        </CardHeader>
      </Card>
    );
  }
  return (
    <div className="ops-main">
      <PropertiesPage
        canWrite={user.permissions.includes("properties.write")}
        canManageAmenities={user.permissions.includes("amenities.write")}
        canAssignOwner={user.permissions.includes("properties.write")}
      />
    </div>
  );
}

*/

export function StaffProfilePage() {
  const { user, setUser } = useSessionUser();
  return (
    <>
      <PortalHeading eyebrow="YOUR ACCOUNT" title="Your profile" description="Update your contact details." />
      <ProfilePanel user={user} onUpdated={setUser} passwordMode="managed" />
    </>
  );
}
