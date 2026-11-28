// ADMIN TEAM PERMISSION RULES – plain functions with no database, so they can be unit tested (npm test).
//   ADMIN – the owner: everything, including the team (Staff), store settings, the activity log,
//           password-reset links and blocking accounts.
//   STAFF – a team member who can only use the dashboard sections they were given below.
// The server checks these for every page section, form button and admin API call – the browser never decides.

type TeamUser = { role: string; permissions?: string[] };

export const PERMISSIONS = {
  orders: "Orders – view, move, cancel, assign delivery",
  products: "Products & categories – add, edit, archive",
  inventory: "Inventory – stock counts",
  customers: "Customers, farmers & delivery partners – view, approve",
  payments: "Payments & refunds",
  delivery: "Delivery – partners, PIN codes, slots",
  coupons: "Offers & coupons",
  reports: "Reports & analytics",
  messages: "Support requests, contact messages & customer feedback",
  system: "System health & error log",
} as const;
export type Permission = keyof typeof PERMISSIONS;
/** Things only the owner (ADMIN) can do. */
export type OwnerOnly = "staff" | "settings" | "activity" | "accounts";

export const isPermission = (p: string): p is Permission => Object.prototype.hasOwnProperty.call(PERMISSIONS, p);
export const cleanPermissions = (list: unknown[]) => [...new Set(list.map(String).filter(isPermission))];

export function can(user: TeamUser | null | undefined, perm: Permission | OwnerOnly): boolean {
  if (!user) return false;
  if (user.role === "ADMIN") return true;
  if (user.role !== "STAFF") return false;
  return isPermission(perm) && (user.permissions ?? []).includes(perm);
}
export const isTeam = (user: Pick<TeamUser, "role"> | null | undefined) => user?.role === "ADMIN" || user?.role === "STAFF";

/** The permission an admin API path needs (/api/admin/<section>/…). */
export function permissionForApiPath(pathname: string): Permission | OwnerOnly {
  const parts = pathname.split("/");
  const seg = parts[3] ?? "";
  if (seg === "products" && parts[5] === "stock") return "inventory"; // /api/admin/products/<id>/stock
  const map: Record<string, Permission> = {
    products: "products", categories: "products", subcategories: "products", batches: "products",
    coupons: "coupons", "delivery-slots": "delivery", "service-areas": "delivery", orders: "orders",
    reports: "reports", support: "messages",
  };
  return map[seg] ?? "settings"; // unknown sections: owner only
}

