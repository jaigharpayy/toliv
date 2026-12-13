import type { ReactNode } from "react";
import { Link, Outlet, useRouterState } from "@tanstack/react-router";
import { LogOut, type LucideIcon } from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import { Button } from "@/components/ui/button";
import type { Portal } from "./api";
import { PORTALS } from "./portals";
import { RequirePortal, useSessionUser } from "./session";

export interface PortalNavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  /** Hide the item unless the user holds this permission. */
  permission?: string;
  exact?: boolean;
}

function PortalChrome({ portal, nav }: { portal: Portal; nav: PortalNavItem[] }) {
  const { user, logout } = useSessionUser();
  const path = useRouterState({ select: (s) => s.location.pathname });
  const items = nav.filter(
    (item) => !item.permission || user.permissions.includes(item.permission),
  );
  return (
    <div className="ops-theme min-h-screen bg-background">
      <header className="sticky top-0 z-20 border-b bg-background/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
          <Link
            to={PORTALS[portal].homePath}
            className="inline-flex items-center gap-2"
            aria-label="Portal home"
          >
            <BrandLogo size="sm" />
            <span className="rounded-md bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
              {PORTALS[portal].label}
            </span>
          </Link>
          <div className="ml-auto flex min-w-0 items-center gap-2">
            <span
              className="hidden max-w-[16rem] truncate text-sm text-muted-foreground sm:inline"
              title={user.email}
            >
              {user.name || user.email}
            </span>
            <Button variant="outline" size="sm" onClick={() => void logout()}>
              <LogOut className="h-4 w-4" />
              <span>Sign out</span>
            </Button>
          </div>
          <nav
            aria-label={`${PORTALS[portal].label} navigation`}
            className="-mx-1 flex w-full gap-1 overflow-x-auto"
          >
            {items.map((item) => {
              const active = item.exact
                ? path === item.to
                : path === item.to || path.startsWith(`${item.to}/`);
              const Icon = item.icon;
              return (
                <Button
                  key={item.to}
                  asChild
                  size="sm"
                  variant={active ? "secondary" : "ghost"}
                  className="shrink-0"
                >
                  <Link to={item.to} aria-current={active ? "page" : undefined}>
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </Link>
                </Button>
              );
            })}
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6 sm:py-8">
        <Outlet />
      </main>
    </div>
  );
}

/** Protected layout shared by the staff, owner and corporate portals. */
export function PortalLayout({ portal, nav }: { portal: Portal; nav: PortalNavItem[] }) {
  return (
    <RequirePortal portal={portal}>
      <PortalChrome portal={portal} nav={nav} />
    </RequirePortal>
  );
}

export function PortalHeading({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </div>
      {action}
    </div>
  );
}
