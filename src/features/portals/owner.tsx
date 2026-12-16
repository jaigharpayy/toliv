import { photoSrc } from "@/features/admin/properties-api";
import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Building2, MapPin, UserRound, CalendarDays, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { apiJson } from "@/features/admin/auth-api";
import {
  GENDER_POLICY_LABELS,
  ROOM_OPTION_LABELS,
  type GenderPolicy,
  type RoomOption,
} from "@/features/admin/properties-api";
import { PortalHeading, PortalLayout, type PortalNavItem } from "@/features/auth/portal-layout";
import { ProfilePanel } from "@/features/auth/profile-panel";
import { useSessionUser } from "@/features/auth/session";
import { fetchOwnerBookings } from "@/features/operations/bookings-api";
import { fetchOwnerInvoices } from "@/features/operations/invoices-api";

interface OwnerProperty {
  id: string;
  name: string;
  slug: string;
  locality: string;
  zone: string;
  status: string;
  genderPolicy: GenderPolicy;
  roomOptions: RoomOption[];
  photos: Array<{ id: string; data: string; url?: string | null; alt: string }>;
  updatedAt: string;
}

const ownerNav: PortalNavItem[] = [
  {
    to: "/owner",
    label: "My properties",
    icon: Building2,
    exact: true,
    permission: "properties.read",
  },
  {
    to: "/owner/inventory",
    label: "Rooms & availability",
    icon: CalendarDays,
    permission: "inventory.read",
  },
  { to: "/owner/bookings", label: "Bookings", icon: CalendarDays, permission: "bookings.read" },
  {
    to: "/owner/invoices",
    label: "Financial visibility",
    icon: FileText,
    permission: "invoices.read",
  },
  { to: "/owner/profile", label: "Profile", icon: UserRound },
];

export function OwnerLayout() {
  return <PortalLayout portal="owner" nav={ownerNav} wide />;
}

/** Direct-URL guard: owner pages render only with the matching owner permission. */
export function OwnerAccessGuard({
  permission,
  title,
  children,
}: {
  permission: string;
  title: string;
  children: ReactNode;
}) {
  const { user } = useSessionUser();
  if (user.permissions.includes(permission)) return <>{children}</>;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">
          <h1>{title}</h1>
        </CardTitle>
        <CardDescription>
          This section is not enabled for your owner account. Contact TOLIV to request access.
        </CardDescription>
      </CardHeader>
    </Card>
  );
}

export function OwnerPropertiesPage() {
  return (
    <OwnerAccessGuard permission="properties.read" title="My properties">
      <OwnerPropertiesContent />
    </OwnerAccessGuard>
  );
}

function OwnerPropertiesContent() {
  const { user } = useSessionUser();
  const query = useQuery({
    queryKey: ["owner", "properties", user.id],
    queryFn: async () =>
      (await apiJson<{ properties: OwnerProperty[] }>("/api/owner/properties")).properties,
  });

  return (
    <>
      <PortalHeading
        title="My properties"
        description="Properties TOLIV has linked to your owner account."
      />
      {query.isPending ? (
        <p role="status" className="text-sm text-muted-foreground">
          Loading your properties…
        </p>
      ) : query.isError ? (
        <Card>
          <CardContent className="space-y-3 pt-6">
            <p role="alert" className="text-sm text-destructive">
              {query.error instanceof Error
                ? query.error.message
                : "Unable to load your properties."}
            </p>
            <Button variant="outline" onClick={() => void query.refetch()}>
              Retry
            </Button>
          </CardContent>
        </Card>
      ) : query.data.length === 0 ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">
              <h2>No properties linked yet</h2>
            </CardTitle>
            <CardDescription>
              When TOLIV links a property to your account, it will appear here.
            </CardDescription>
          </CardHeader>
        </Card>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {query.data.map((p) => (
            <li key={p.id}>
              <Card className="h-full overflow-hidden">
                {p.photos[0] ? (
                  <img
                    src={photoSrc(p.photos[0])}
                    alt={p.photos[0].alt}
                    className="aspect-[4/3] w-full object-cover"
                  />
                ) : (
                  <div className="flex aspect-[4/3] items-center justify-center bg-muted text-sm text-muted-foreground">
                    No photo yet
                  </div>
                )}
                <CardHeader className="space-y-1">
                  <CardTitle className="text-base">
                    <h2>{p.name}</h2>
                  </CardTitle>
                  <CardDescription className="flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" />
                    {p.locality} · {p.zone}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-1 text-sm">
                  <p>
                    <span className="text-muted-foreground">Status:</span> {p.status}
                  </p>
                  <p>
                    <span className="text-muted-foreground">Policy:</span>{" "}
                    {GENDER_POLICY_LABELS[p.genderPolicy] ?? p.genderPolicy}
                  </p>
                  {p.roomOptions.length > 0 && (
                    <p>
                      <span className="text-muted-foreground">Rooms:</span>{" "}
                      {p.roomOptions.map((r) => ROOM_OPTION_LABELS[r] ?? r).join(", ")}
                    </p>
                  )}
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

export function OwnerProfilePage() {
  const { user, setUser } = useSessionUser();
  return (
    <>
      <PortalHeading eyebrow="YOUR ACCOUNT" title="Your profile" description="Update your contact details." />
      <ProfilePanel user={user} onUpdated={setUser} passwordMode="managed" />
    </>
  );
}

export function OwnerBookingsPage() {
  return (
    <OwnerAccessGuard permission="bookings.read" title="Bookings">
      <OwnerBookingsContent />
    </OwnerAccessGuard>
  );
}

function OwnerBookingsContent() {
  const query = useQuery({ queryKey: ["owner-bookings"], queryFn: fetchOwnerBookings });
  return (
    <>
      <PortalHeading title="Bookings" description="Bookings for your properties." />
      {query.isPending ? (
        <p>Loading…</p>
      ) : (
        <ul>
          {query.data?.bookings.map((b) => (
            <li key={b.id} className="framed-tool mb-2">
              {b.number} · {b.checkIn} → {b.checkOut} · {b.status}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

export function OwnerInvoicesPage() {
  return (
    <OwnerAccessGuard permission="invoices.read" title="Financial visibility">
      <OwnerInvoicesContent />
    </OwnerAccessGuard>
  );
}

function OwnerInvoicesContent() {
  const query = useQuery({ queryKey: ["owner-invoices"], queryFn: fetchOwnerInvoices });
  return (
    <>
      <PortalHeading
        title="Financial visibility"
        description="Issued invoices and collection totals for your properties."
      />
      {query.isPending ? (
        <p>Loading…</p>
      ) : (
        <>
          <div className="ops-metrics">
            {Object.entries(query.data?.totals ?? {}).map(([key, value]) => (
              <div key={key}>
                <span>{key}</span>
                <strong>₹{(value / 100).toLocaleString("en-IN")}</strong>
              </div>
            ))}
          </div>
          <ul>
            {query.data?.invoices.map((i) => (
              <li key={i.id} className="framed-tool mb-2">
                <div className="flex justify-between">
                  <strong>{i.number}</strong>
                  <span>{i.status}</span>
                </div>
                <div className="grid grid-cols-2 text-sm">
                  <span>Invoiced</span>
                  <span>₹{(i.pricing.grandTotal / 100).toLocaleString("en-IN")}</span>
                  <span>Gross collected</span>
                  <span>
                    ₹{((i.grossCollectedPaise ?? i.paidPaise) / 100).toLocaleString("en-IN")}
                  </span>
                  <span>Refunded</span>
                  <span>₹{(i.refundedPaise / 100).toLocaleString("en-IN")}</span>
                  <span>Outstanding</span>
                  <span>₹{((i.outstandingPaise ?? 0) / 100).toLocaleString("en-IN")}</span>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
