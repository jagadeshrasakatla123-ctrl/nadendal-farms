// Unit tests for the admin team permission rules in src/lib/staffRules.ts – run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { can, cleanPermissions, isPermission, isTeam, PERMISSIONS, permissionForApiPath } from "../../src/lib/staffRules.ts";

test("the owner (ADMIN) can do everything, including owner-only sections", () => {
  const owner = { role: "ADMIN" };
  for (const p of [...Object.keys(PERMISSIONS), "staff", "settings", "activity", "accounts"] as const) {
    assert.equal(can(owner, p as any), true, p);
  }
});

test("staff can only use the sections they were given, and never owner-only ones", () => {
  const staff = { role: "STAFF", permissions: ["orders", "inventory"] };
  assert.equal(can(staff, "orders"), true);
  assert.equal(can(staff, "inventory"), true);
  assert.equal(can(staff, "payments"), false);
  assert.equal(can(staff, "products"), false);
  for (const p of ["staff", "settings", "activity", "accounts"] as const) assert.equal(can(staff, p), false, p);
  // even if someone wrote an owner-only word into their permission list
  assert.equal(can({ role: "STAFF", permissions: ["settings", "staff"] }, "settings"), false);
});

test("customers, farmers, delivery partners and signed-out visitors get nothing", () => {
  for (const role of ["CUSTOMER", "FARMER", "DELIVERY"]) {
    assert.equal(can({ role, permissions: ["orders"] }, "orders"), false, role);
  }
  assert.equal(can(null, "orders"), false);
  assert.equal(can(undefined, "orders"), false);
  assert.equal(isTeam({ role: "STAFF" }), true);
  assert.equal(isTeam({ role: "ADMIN" }), true);
  assert.equal(isTeam({ role: "FARMER" }), false);
  assert.equal(isTeam(null), false);
});

test("permission lists are cleaned: unknown words and repeats are dropped", () => {
  assert.deepEqual(cleanPermissions(["orders", "bogus", "orders", "payments", "settings", "__proto__"]), ["orders", "payments"]);
  assert.equal(isPermission("toString"), false);
  assert.equal(isPermission("reports"), true);
});

test("each admin API path needs the right permission; unknown paths are owner-only", () => {
  assert.equal(permissionForApiPath("/api/admin/products"), "products");
  assert.equal(permissionForApiPath("/api/admin/products/abc/images"), "products");
  assert.equal(permissionForApiPath("/api/admin/products/abc/stock"), "inventory");
  assert.equal(permissionForApiPath("/api/admin/categories/x"), "products");
  assert.equal(permissionForApiPath("/api/admin/batches"), "products");
  assert.equal(permissionForApiPath("/api/admin/coupons/x"), "coupons");
  assert.equal(permissionForApiPath("/api/admin/delivery-slots"), "delivery");
  assert.equal(permissionForApiPath("/api/admin/service-areas/522002"), "delivery");
  assert.equal(permissionForApiPath("/api/admin/orders/x/status"), "orders");
  assert.equal(permissionForApiPath("/api/admin/something-new"), "settings");
  assert.equal(permissionForApiPath("/api/admin"), "settings");
});
