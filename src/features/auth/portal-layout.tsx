import type { ReactNode } from "react";
import { Link, Outlet, useRouterState } from "@tanstack/react-router";
import { ArrowUpRight, ChevronDown, LogOut, UserRound, type LucideIcon } from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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

export function ProfileMenu({
  name,
  email,
  role,
  profileTo,
  onLogout,
  icon: Icon,
  label = "Profile",
  customerSite = false,
}: {
  name?: string | null;
  email: string;
  role: string;
  profileTo: string;
  onLogout: () => Promise<void>;
  icon: LucideIcon;
  label?: string;
  customerSite?: boolean;
}) {
  const displayName = name || email;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="sm" className="portal-profile-trigger shrink-0">
          <Icon className="h-4 w-4" aria-hidden />
          {label}
          <ChevronDown className="h-4 w-4" aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={8} className="portal-profile-menu w-64">
        <DropdownMenuLabel className="normal-case">
          <span className="block truncate">{displayName}</span>
          <span className="mt-1 block text-xs font-normal text-muted-foreground">{role}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link to={profileTo}>
            <UserRound />
            Profile
          </Link>
        </DropdownMenuItem>
        {customerSite && (
          <DropdownMenuItem asChild>
            <Link to="/">
              <ArrowUpRight />
              Customer site
            </Link>
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onSelect={() => void onLogout()}>
          <LogOut />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function PortalChrome({ portal, nav, wide }: { portal: Portal; nav: PortalNavItem[]; wide: boolean }) {
  const { user, logout } = useSessionUser();
  const path = useRouterState({ select: (s) => s.location.pathname });
  const items = nav.filter(
    (item) => !item.permission || user.permissions.includes(item.permission),
  );
  return (
    <div className="ops-theme min-h-screen bg-background">
      <header className="portal-header sticky top-0 z-20 border-b bg-background/95 backdrop-blur">
        <div className="portal-header-inner w-full px-6">
          <div className="portal-header-row flex items-center gap-4 py-3">
          <Link
            to={PORTALS[portal].homePath}
            className="portal-brand inline-flex items-center gap-2"
            aria-label="Portal home"
          >
            <BrandLogo size="sm" />
            <span className="rounded-md bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
              {PORTALS[portal].label}
            </span>
          </Link>
          <div className="portal-actions ml-auto flex min-w-0 items-center gap-2">
            {nav.some((item) => item.to.endsWith("/profile")) && (() => {
              const profile = nav.find((item) => item.to.endsWith("/profile"))!;
              return (
                <ProfileMenu
                  name={user.name}
                  email={user.email}
                  role={PORTALS[portal].label}
                  profileTo={profile.to}
                  onLogout={logout}
                  icon={profile.icon}
                  label={profile.label}
                />
              );
            })()}
          </div>
          </div>
          <nav
            aria-label={`${PORTALS[portal].label} navigation`}
            className="portal-nav -mx-1 flex w-full gap-1 overflow-x-auto"
          >
            {items.map((item) => {
              const active = item.exact
                ? path === item.to
                : path === item.to || path.startsWith(`${item.to}/`);
              const Icon = item.icon;
              if (item.to.endsWith("/profile")) return null;
              return (
                <Button
                  key={item.to}
                  asChild
                  size="sm"
                  variant={active ? "secondary" : "ghost"}
                  className="portal-nav-item shrink-0"
                >
                  <Link
                    to={item.to}
                    activeOptions={{ exact: item.exact ?? false }}
                    aria-current={active ? "page" : undefined}
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </Link>
                </Button>
              );
            })}
          </nav>
        </div>
      </header>
      <main className={wide ? "portal-main portal-main-wide" : "portal-main mx-auto max-w-6xl"}>
        <Outlet />
      </main>
    </div>
  );
}

/** Protected layout shared by the staff, owner and corporate portals. */
export function PortalLayout({
  portal,
  nav,
  wide = false,
}: {
  portal: Portal;
  nav: PortalNavItem[];
  wide?: boolean;
}) {
  return (
    <RequirePortal portal={portal}>
      <PortalChrome portal={portal} nav={nav} wide={wide} />
    </RequirePortal>
  );
}

export function PortalHeading({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        {eyebrow && <span className="eyebrow">{eyebrow}</span>}
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </div>
      {action}
    </div>
  );
}
