import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Link, Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import {
  Activity,
  Building2,
  CalendarDays,
  Inbox,
  FileText,
  KeyRound,
  BriefcaseBusiness,
  Users,
  ListChecks,
  BarChart3,
  Settings2,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  Undo2,
  RotateCcw,
  FlaskConical,
  ArrowUpRight,
  Search,
  X,
  Plus,
  LogOut,
  UserCog,
  UserRound,
  Lock,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { BrandLogo } from "@/components/brand-logo";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { fetchAdminMe, logoutAdmin, type AdminUser } from "./auth-api";
import { useAdmin, AdminProvider } from "./state";
import { emptyFilters, type Property } from "./model";
export const adminLinks = [
  { path: "/admin", label: "Overview", icon: Activity },
  { path: "/admin/owner-enquiries", label: "Owner Enquiries", icon: Inbox },
  { path: "/admin/properties", label: "Properties", icon: Building2 },
  { path: "/admin/inventory", label: "Inventory", icon: CalendarDays },
  { path: "/admin/enquiries", label: "Enquiries", icon: Inbox },
  { path: "/admin/quotes", label: "Quotes", icon: FileText },
  { path: "/admin/invoices", label: "Invoices", icon: FileText },
  { path: "/admin/bookings", label: "Bookings", icon: KeyRound },
  { path: "/admin/relocation", label: "Relocation", icon: BriefcaseBusiness },
  { path: "/admin/owners", label: "Owners", icon: Users },
  { path: "/admin/tasks", label: "Tasks", icon: ListChecks },
  { path: "/admin/reports", label: "Reports", icon: BarChart3 },
  { path: "/admin/settings", label: "Settings", icon: Settings2 },
  { path: "/admin/users", label: "Users", icon: UserCog },
  { path: "/admin/profile", label: "Profile", icon: UserRound },
] as const;

/**
 * Admin pages temporarily switched off: shown locked in the sidebar and redirected to the
 * overview when opened directly. Remove a path here to re-enable it; routes and pages are kept.
 */
export const DISABLED_ADMIN_PATHS = new Set<string>([
  "/admin/relocation",
  "/admin/owners",
  "/admin/tasks",
]);

/** Pages backed by the server API. */
const LIVE_ADMIN_PATHS = new Set<string>([
  "/admin",
  "/admin/owner-enquiries",
  "/admin/properties",
  "/admin/inventory",
  "/admin/enquiries",
  "/admin/users",
  "/admin/profile",
  "/admin/quotes",
  "/admin/bookings",
  "/admin/invoices",
  "/admin/tasks",
  "/admin/reports",
  "/admin/settings",
]);
export function AdminLayout() {
  const navigate = useNavigate();
  const [session, setSession] = useState<
    | { status: "checking" }
    | { status: "authenticated"; user: AdminUser }
    | { status: "unauthenticated" }
    | { status: "unreachable"; message: string }
  >({ status: "checking" });
  const checkSession = useCallback(async () => {
    setSession({ status: "checking" });
    const result = await fetchAdminMe();
    setSession(result);
    if (result.status === "unauthenticated") {
      void navigate({ to: "/admin/login", search: { as: "admin" }, replace: true });
    }
  }, [navigate]);
  useEffect(() => {
    void checkSession();
  }, [checkSession]);
  const handleLogout = async () => {
    await logoutAdmin();
    setSession({ status: "unauthenticated" });
    await navigate({ to: "/admin/login", search: { as: "admin" }, replace: true });
  };
  if (session.status === "checking") {
    return (
      <main className="ops-theme flex min-h-screen items-center justify-center bg-background p-6">
        <p role="status" className="text-sm text-muted-foreground">
          Checking admin session…
        </p>
      </main>
    );
  }
  if (session.status === "unauthenticated") {
    return (
      <main className="ops-theme flex min-h-screen items-center justify-center bg-background p-6">
        <p role="status" className="text-sm text-muted-foreground">
          Redirecting to admin sign in…
        </p>
      </main>
    );
  }
  if (session.status === "unreachable") {
    return (
      <main className="ops-theme flex min-h-screen items-center justify-center bg-background p-6">
        <div className="max-w-md space-y-4 rounded-xl border bg-card p-6 text-center shadow">
          <h1 className="text-lg font-semibold">Admin authentication unavailable</h1>
          <p className="text-sm text-muted-foreground" role="alert">
            {session.message}
          </p>
          <div className="flex justify-center gap-2">
            <Button onClick={() => void checkSession()}>Retry</Button>
            <Button asChild variant="outline">
              <Link to="/admin/login">Sign in</Link>
            </Button>
          </div>
        </div>
      </main>
    );
  }
  return (
    <AdminProvider>
      <AdminShell user={session.user} onLogout={handleLogout} />
    </AdminProvider>
  );
}
function AdminShell({ user, onLogout }: { user: AdminUser; onLogout: () => Promise<void> }) {
  const { w, ready, error, notice, dispatch, undo, canUndo, reset, dismiss } = useAdmin();
  const [collapsed, setCollapsed] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const path = useRouterState({ select: (s) => s.location.pathname });
  const training = !LIVE_ADMIN_PATHS.has(path.replace(/\/+$/, ""));
  const blocked = DISABLED_ADMIN_PATHS.has(path.replace(/\/+$/, ""));
  const goTo = useNavigate();
  useEffect(() => {
    if (blocked) void goTo({ to: "/admin", replace: true });
  }, [blocked, goTo]);
  const nav = (mini = false) => (
    <nav aria-label="Operations navigation">
      {adminLinks.map((item) =>
        DISABLED_ADMIN_PATHS.has(item.path) ? (
          <span key={item.path} className="ops-nav-item ops-nav-disabled" aria-disabled="true">
            <item.icon aria-hidden />
            {!mini && <span>{item.label}</span>}
            <Lock className="ops-nav-lock" aria-hidden />
          </span>
        ) : (
          <Button
            key={item.path}
            asChild
            variant="ghost"
            title={item.label}
            className={path === item.path ? "ops-nav-item active" : "ops-nav-item"}
          >
            <Link
              to={item.path}
              // Exact matching: "/admin" must not stay highlighted on every sub-page.
              activeOptions={{ exact: true }}
              aria-current={path === item.path ? "page" : undefined}
              onClick={() => setDrawer(false)}
            >
              <item.icon />
              {!mini && <span>{item.label}</span>}
            </Link>
          </Button>
        ),
      )}
    </nav>
  );
  return (
    <div className={`ops-app ${collapsed ? "ops-collapsed" : ""}`}>
      <aside className="ops-sidebar">
        <div className="ops-brand">
          <strong aria-label="TOLIV">
            <BrandLogo compact={collapsed} />
          </strong>
          {!collapsed && <small>OPERATIONS</small>}
        </div>
        {nav(collapsed)}
        {!collapsed && training && (
          <div className="ops-sidebar-note">
            <FlaskConical />
            <span>
              Admin session verified
              <br />
              Workspace data still local
            </span>
          </div>
        )}
      </aside>
      <div className="ops-body">
        <header className="ops-header">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              className="ops-desktop"
              title={collapsed ? "Expand navigation" : "Collapse navigation"}
              aria-label={collapsed ? "Expand navigation" : "Collapse navigation"}
              onClick={() => setCollapsed(!collapsed)}
            >
              {collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="ops-mobile"
              aria-label="Open operations navigation"
              onClick={() => setDrawer(true)}
            >
              <Menu />
            </Button>
            <span className="ops-mobile" aria-label="TOLIV">
              <BrandLogo compact />
            </span>
            <span>Operations console</span>
          </div>
          <div className="flex gap-2 items-center">
            <span className="hidden text-xs font-normal text-muted-foreground md:inline">
              {user.email}
            </span>
            {training && (
              <>
                <Button
                  variant="outline"
                  size="icon"
                  title="Undo last change"
                  aria-label="Undo last change"
                  disabled={!canUndo}
                  onClick={undo}
                >
                  <Undo2 />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  title="Reset workspace"
                  aria-label="Reset workspace"
                  onClick={() => setConfirm(true)}
                >
                  <RotateCcw />
                </Button>
              </>
            )}
            <Button
              variant="ghost"
              size="sm"
              title="Sign out"
              aria-label="Sign out"
              onClick={() => void onLogout()}
            >
              <LogOut />
              <span className="hidden sm:inline">Sign out</span>
            </Button>
            <Button asChild variant="outline" className="ops-customer-link">
              <Link to="/">
                Customer site <ArrowUpRight />
              </Link>
            </Button>
          </div>
        </header>
        {training && (
          <div className="ops-training">
            <FlaskConical size={15} />
            <strong>Training workspace — local only</strong>
            <span>No real PII · no server writes · no external sends</span>
          </div>
        )}
        <main className="ops-main">
          {(error || notice) && (
            <div
              className={error ? "ops-feedback error" : "ops-feedback"}
              role={error ? "alert" : "status"}
            >
              <span>{error || notice}</span>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Dismiss notification"
                onClick={dismiss}
              >
                <X />
              </Button>
            </div>
          )}
          {!ready ? (
            <p role="status">Loading local training workspace…</p>
          ) : blocked ? null : (
            <Outlet />
          )}
        </main>
        <footer className="ops-footer">
          {training && <span>{w.audit.length} local audit events</span>}
          <span>
            Signed in as {user.email} ({user.role})
          </span>
        </footer>
      </div>
      <Sheet open={drawer} onOpenChange={setDrawer}>
        <SheetContent side="left" className="ops-drawer">
          <SheetHeader>
            <SheetTitle>
              <BrandLogo size="sm" />
              <span className="sr-only">TOLIV operations</span>
            </SheetTitle>
            <SheetDescription>Signed in as {user.email}</SheetDescription>
          </SheetHeader>
          {nav()}
        </SheetContent>
      </Sheet>
      <Confirm
        open={confirm}
        onClose={() => setConfirm(false)}
        title="Reset training workspace?"
        description="Remove all internal training records from this browser. Customer selections and the public catalogue are not changed."
        onConfirm={() => {
          reset();
          setConfirm(false);
        }}
      />
    </div>
  );
}
export function PageHeading({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow: string;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="ops-page-heading">
      <div>
        <span className="eyebrow">{eyebrow}</span>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {action}
    </div>
  );
}
export function Toolbar() {
  const { w, filters: f, setFilters } = useAdmin();
  return (
    <div className="ops-toolbar">
      <label className="ops-search">
        <Search size={16} />
        <Input
          aria-label="Search local records"
          placeholder="Search local records"
          value={f.query}
          onChange={(e) => setFilters({ ...f, query: e.target.value })}
        />
      </label>
      <label>
        From
        <Input
          type="date"
          value={f.from}
          onChange={(e) => setFilters({ ...f, from: e.target.value })}
        />
      </label>
      <label>
        To
        <Input
          type="date"
          value={f.to}
          onChange={(e) => setFilters({ ...f, to: e.target.value })}
        />
      </label>
      <label>
        Zone
        <select value={f.zone} onChange={(e) => setFilters({ ...f, zone: e.target.value })}>
          <option value="">All zones</option>
          {w.settings.zones.map((z) => (
            <option key={z}>{z}</option>
          ))}
        </select>
      </label>
      <label>
        Property
        <select value={f.property} onChange={(e) => setFilters({ ...f, property: e.target.value })}>
          <option value="">All properties</option>
          {w.properties
            .filter((p) => !p.archived)
            .map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
        </select>
      </label>
      <Button
        variant="ghost"
        title="Clear filters"
        aria-label="Clear filters"
        size="icon"
        onClick={() => setFilters(emptyFilters)}
      >
        <X />
      </Button>
    </div>
  );
}
export function Empty({
  title = "No local records yet",
  children,
}: {
  title?: string;
  children?: ReactNode;
}) {
  return (
    <div className="ops-empty">
      <Inbox />
      <h3>{title}</h3>
      {children}
    </div>
  );
}
export function Table({ headers, children }: { headers: string[]; children: ReactNode }) {
  return (
    <div className="ops-table-scroll" tabIndex={0} aria-label="Scrollable operations table">
      <table className="ops-table">
        <thead>
          <tr>
            {headers.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
export function Status({ children }: { children: ReactNode }) {
  return <span className="ops-status">{children}</span>;
}
export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="ops-field">
      <span>{label}</span>
      {children}
    </label>
  );
}
export function Editor({
  open,
  title,
  children,
  onClose,
  onSave,
  wide = false,
}: {
  open: boolean;
  title: string;
  children: ReactNode;
  onClose: () => void;
  onSave: () => void;
  wide?: boolean;
}) {
  const { error } = useAdmin();
  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v) onClose();
      }}
    >
      <DialogContent className={`ops-dialog ${wide ? "ops-dialog-wide" : ""}`}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            Training workspace — local only. Use synthetic aliases and records; never paste real
            personal details.
          </DialogDescription>
        </DialogHeader>
        <div
          className="ops-editor-body"
          onFocus={(e) => e.target.scrollIntoView?.({ block: "nearest" })}
        >
          {error && (
            <p className="ops-feedback error" role="alert">
              {error}
            </p>
          )}
          {children}
        </div>
        <div className="ops-editor-footer">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={onSave}>Save local record</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
export function Confirm({
  open,
  onClose,
  title,
  description,
  onConfirm,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description: string;
  onConfirm: () => void;
}) {
  const { error } = useAdmin();
  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v) onClose();
      }}
    >
      <DialogContent className="ops-dialog">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {error && (
          <p className="ops-feedback error" role="alert">
            {error}
          </p>
        )}
        <div className="ops-editor-footer">
          <Button variant="outline" onClick={onClose}>
            Keep record
          </Button>
          <Button variant="destructive" onClick={onConfirm}>
            Confirm local action
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
export function PropertySelect({
  value,
  onChange,
  allowEmpty = true,
}: {
  value: string;
  onChange: (id: string) => void;
  allowEmpty?: boolean;
}) {
  const { w } = useAdmin();
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)}>
      {allowEmpty && <option value="">Unknown / select property</option>}
      {w.properties
        .filter((p) => !p.archived)
        .map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
    </select>
  );
}
export function OperatorSelect({
  value,
  onChange,
}: {
  value: string;
  onChange: (id: string) => void;
}) {
  const { w } = useAdmin();
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">Unassigned</option>
      {w.settings.team.map((t) => (
        <option key={t}>{t}</option>
      ))}
    </select>
  );
}
export function Money({ value }: { value: number | null }) {
  return (
    <>
      {value === null
        ? "Unknown"
        : new Intl.NumberFormat("en-IN", {
            style: "currency",
            currency: "INR",
            maximumFractionDigits: 2,
          }).format(value)}
    </>
  );
}
export function ActionIcon({
  title,
  children,
  onClick,
  disabled = false,
}: {
  title: string;
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <Button
      variant="ghost"
      size="icon"
      title={title}
      aria-label={title}
      onClick={onClick}
      disabled={disabled}
    >
      {children}
    </Button>
  );
}
export function CreateButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <Button onClick={onClick}>
      <Plus />
      {label}
    </Button>
  );
}
export function PropertyPreview({
  property: p,
  onClose,
}: {
  property: Property | null;
  onClose: () => void;
}) {
  return (
    <Dialog
      open={Boolean(p)}
      onOpenChange={(v) => {
        if (!v) onClose();
      }}
    >
      <DialogContent className="ops-dialog ops-dialog-wide">
        <DialogHeader>
          <DialogTitle>Customer preview — local draft only</DialogTitle>
          <DialogDescription>
            This is not a published customer listing and changes no customer catalogue data.
          </DialogDescription>
        </DialogHeader>
        {p && (
          <div className="ops-editor-body">
            <h2>{p.name}</h2>
            <p>
              {p.locality} · {p.zone}
            </p>
            <div className="ops-photo-grid">
              {p.photos.map((photo) => (
                <img key={photo.id} src={photo.data} alt={photo.alt} />
              ))}
            </div>
            {!p.photos.length && <Empty title="Own property photos not supplied" />}
            <dl>
              {[
                ["Rooms", p.rooms.join(" / ")],
                ["Amenities", p.amenities],
                ["House rules", p.rules],
                ["Check-in / out", p.policy],
                ["Deposit", p.depositTerms],
                ["Cancellation", p.cancellation],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v || "Confirm with TOLIV"}</dd>
                </div>
              ))}
            </dl>
            <p>Exact TOLIV quote: Confirm with TOLIV</p>
            <p>
              Published monthly PG tier: {p.pgTier || "Unknown"} · <Money value={p.pgMin} /> –{" "}
              <Money value={p.pgMax} />
            </p>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
