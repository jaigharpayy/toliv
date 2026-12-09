import type { Portal, Role } from "./api";

export interface PortalConfig {
  portal: Portal;
  role: Role;
  label: string;
  /** One of the two shared login panels; the role is preselected with `?as=<portal>`. */
  loginPath: "/admin/login" | "/login";
  homePath: "/admin" | "/staff" | "/owner" | "/account" | "/corporate/dashboard";
  heading: string;
  description: string;
}

export const PORTALS: Record<Portal, PortalConfig> = {
  admin: {
    portal: "admin",
    role: "ADMIN",
    label: "Admin",
    loginPath: "/admin/login",
    homePath: "/admin",
    heading: "Sign in to TOLIV Admin",
    description: "Use your administrator credentials to access the operations console.",
  },
  staff: {
    portal: "staff",
    role: "COMPANY_STAFF",
    label: "Company staff",
    loginPath: "/admin/login",
    homePath: "/staff",
    heading: "Sign in to TOLIV Staff",
    description: "Use the staff account your administrator created for you.",
  },
  owner: {
    portal: "owner",
    role: "PROPERTY_OWNER",
    label: "Property owner",
    loginPath: "/admin/login",
    homePath: "/owner",
    heading: "Sign in to TOLIV for Owners",
    description: "View the properties TOLIV has assigned to your owner account.",
  },
  customer: {
    portal: "customer",
    role: "CUSTOMER",
    label: "Customer",
    loginPath: "/login",
    homePath: "/account",
    heading: "Sign in to TOLIV",
    description: "Sign in or create an account to manage your TOLIV profile.",
  },
  corporate: {
    portal: "corporate",
    role: "CORPORATE_EMPLOYEE",
    label: "Corporate employee",
    loginPath: "/login",
    homePath: "/corporate/dashboard",
    heading: "Sign in to TOLIV Corporate",
    description: "Use the account you set up from your company invitation.",
  },
};

export const ROLE_TO_PORTAL: Record<Role, Portal> = {
  ADMIN: "admin",
  COMPANY_STAFF: "staff",
  PROPERTY_OWNER: "owner",
  CUSTOMER: "customer",
  CORPORATE_EMPLOYEE: "corporate",
};

export const ROLE_LABELS: Record<Role, string> = {
  ADMIN: "Admin",
  COMPANY_STAFF: "Company staff",
  PROPERTY_OWNER: "Property owner",
  CUSTOMER: "Customer",
  CORPORATE_EMPLOYEE: "Corporate employee",
};

/** The two login panels and the roles each one offers in its "Login as" dropdown. */
export const LOGIN_PANELS = {
  operations: ["admin", "staff", "owner"],
  customer: ["customer", "corporate"],
} as const satisfies Record<string, readonly Portal[]>;

export type LoginPanel = keyof typeof LOGIN_PANELS;

export const LOGIN_AS_LABELS: Record<Portal, string> = {
  admin: "Admin",
  staff: "Company Staff",
  owner: "Property Owner",
  customer: "Customer",
  corporate: "Corporate Employee",
};

/** Search params for both login routes: `?as=` preselects a role offered by that panel. */
export function loginSearch(panel: LoginPanel) {
  return (search: { as?: unknown }): { as?: Portal } => {
    const options: readonly string[] = LOGIN_PANELS[panel];
    return typeof search.as === "string" && options.includes(search.as)
      ? { as: search.as as Portal }
      : {};
  };
}
