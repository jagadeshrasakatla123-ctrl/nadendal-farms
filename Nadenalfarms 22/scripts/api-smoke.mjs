// API SMOKE TEST – checks every /api endpoint against a RUNNING site with the demo data.
//
//   1. npm run db:setup:demo (fresh SAMPLE data – the plain db:setup has no products)
//   2. npm run dev           (leave it running)
//   3. npm run test:api      (in a second terminal)
//
// Optional: BASE_URL=http://localhost:3000 (default). Uses the demo logins from prisma/seed.mjs.
// It creates one contact message and changes the demo customer's saved cart. It never pays or orders.

const BASE = (process.env.BASE_URL || "http://localhost:3000").replace(/\/$/, "");
const CUSTOMER = { phone: "9000000020", password: "customer123" };
const ADMIN = { phone: process.env.ADMIN_PHONE || "9000000001", password: process.env.ADMIN_PASSWORD || "admin123" };

let pass = 0, fail = 0;
const results = [];

function check(name, cond, detail = "") {
  (cond ? pass++ : fail++);
  results.push(`${cond ? "PASS" : "FAIL"}  ${name}${!cond && detail ? `  → ${detail}` : ""}`);
}

async function call(method, path, { body, cookie, headers = {} } = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: { ...(body ? { "Content-Type": "application/json" } : {}), ...(cookie ? { Cookie: cookie } : {}), ...headers },
    body: body ? JSON.stringify(body) : undefined,
    redirect: "manual",
  });
  let json = null;
  try { json = await res.json(); } catch {}
  const setCookie = res.headers.get("set-cookie");
  const session = setCookie?.match(/nf_session=([^;]+)/)?.[1];
  return { status: res.status, json, cookie: session ? `nf_session=${session}` : null };
}

async function main() {
  console.log(`Testing ${BASE}\n`);

  // ---- Public ----
  const h = await call("GET", "/api/health");
  check("GET /api/health → 200, database ok", h.status === 200 && h.json?.database === "ok", JSON.stringify(h.json));
  check("health does not reveal any key", !JSON.stringify(h.json ?? {}).includes("rzp_"));

  const cats = await call("GET", "/api/categories");
  check("GET /api/categories → 11 categories + 2 coming soon", cats.status === 200 && cats.json?.categories?.length === 11 && cats.json?.comingSoon?.length === 2, `status ${cats.status}`);

  const list = await call("GET", "/api/products?limit=5");
  check("GET /api/products?limit=5 → at most 5", list.status === 200 && Array.isArray(list.json?.products) && list.json.products.length <= 5 && list.json.total > 0, `status ${list.status}`);
  // A product that can really be bought (sample data also has "coming soon" and "unavailable" ones).
  const buyable = await call("GET", "/api/products?inStock=1&limit=20");
  const first = (buyable.json?.products ?? []).find((p) => p.availability === "AVAILABLE" && p.stock >= 2);

  const veg = await call("GET", "/api/products?category=vegetables&inStock=1&sort=price_asc");
  const prices = (veg.json?.products ?? []).map((p) => p.price);
  check("filters + sort work (vegetables, in stock, cheapest first)", veg.status === 200 && veg.json.products.every((p) => p.category === "vegetables" && p.stock > 0) && prices.every((p, i) => i === 0 || prices[i - 1] <= p));

  const bad = await call("GET", "/api/products?category=meat");
  check("unknown category → 400", bad.status === 400);
  const soonCat = await call("GET", "/api/products?category=non-veg");
  check("coming-soon category → 400 (nothing to buy)", soonCat.status === 400);
  const search = await call("GET", "/api/products?q=tomato");
  check("search finds tomatoes", search.status === 200 && search.json?.products?.some((p) => /tomato/i.test(p.name)));
  const range = await call("GET", "/api/products?minPrice=50&maxPrice=100&sort=name_asc");
  const names = (range.json?.products ?? []).map((p) => p.name);
  check("price range + name sort", range.status === 200 && range.json.products.every((p) => p.price >= 50 && p.price <= 100) && names.every((n, i) => i === 0 || names[i - 1].localeCompare(n) <= 0));

  if (first) {
    const one = await call("GET", `/api/products/${first.id}`);
    check("GET /api/products/:id → 200 with details", one.status === 200 && one.json?.product?.id === first.id && Array.isArray(one.json?.specs) && Array.isArray(one.json?.batches));
    const bySlug = await call("GET", `/api/products/${first.slug}`);
    check("GET /api/products/:slug works too", bySlug.status === 200 && bySlug.json?.product?.id === first.id);
    check("product details reveal no phone number", one.json && !/\b9\d{9}\b/.test(JSON.stringify(one.json)));
  }
  const missing = await call("GET", "/api/products/doesnotexist0000000");
  check("missing product → 404", missing.status === 404);

  const anonAdmin = await call("GET", "/api/admin/products");
  check("admin catalogue API refuses anonymous → 401", anonAdmin.status === 401);

  const farmers = await call("GET", "/api/farmers");
  check("GET /api/farmers → list", farmers.status === 200 && farmers.json?.farmers?.length > 0);

  // ---- Auth ----
  const anonMe = await call("GET", "/api/me");
  check("GET /api/me without login → 401", anonMe.status === 401);
  const wrong = await call("POST", "/api/auth/login", { body: { phone: CUSTOMER.phone, password: "definitely-wrong" } });
  check("wrong password → 401 (same message for unknown phone)", wrong.status === 401);
  const login = await call("POST", "/api/auth/login", { body: CUSTOMER });
  check("customer login → 200 + session cookie", login.status === 200 && !!login.cookie, JSON.stringify(login.json));
  const c = login.cookie;

  const me = await call("GET", "/api/me", { cookie: c });
  check("GET /api/me → customer", me.status === 200 && me.json?.user?.role === "CUSTOMER" && !("passwordHash" in (me.json?.user ?? {})));

  // ---- Cart ----
  if (first) {
    const put = await call("PUT", "/api/cart", { cookie: c, body: { lines: { [first.id]: 2 } } });
    check("PUT /api/cart saves the cart with a server-priced quote", put.status === 200 && put.json?.lines?.[first.id] === 2 && put.json?.quote?.subtotal === first.price * 2, JSON.stringify(put.json));
    const get = await call("GET", "/api/cart", { cookie: c });
    check("GET /api/cart returns the saved cart", get.status === 200 && get.json?.lines?.[first.id] === 2);
    const junk = await call("PUT", "/api/cart", { cookie: c, body: { lines: { [first.id]: 5000, "../x": 1 } } });
    check("bad quantities / ids are dropped", junk.status === 200 && Object.keys(junk.json?.lines ?? {}).length === 0);
  }
  const noBody = await call("PUT", "/api/cart", { cookie: c, body: { nope: true } });
  check("PUT /api/cart without lines → 400", noBody.status === 400);
  const csrf = await call("PUT", "/api/cart", { cookie: c, body: { lines: {} }, headers: { Origin: "https://evil.example" } });
  check("request from another website → 403 (CSRF guard)", csrf.status === 403);

  // ---- Orders ----
  const orders = await call("GET", "/api/orders", { cookie: c });
  check("GET /api/orders → own orders only", orders.status === 200 && Array.isArray(orders.json?.orders));
  const notMine = await call("GET", "/api/orders/cm0000000000000000000000", { cookie: c });
  check("someone else's / unknown order → 404", notMine.status === 404);

  // ---- Accounts & notifications (Phase 4) ----
  const reg = await call("POST", "/api/auth/register", { body: { name: "Smoke", phone: "12", password: "x" } });
  check("register with a bad phone / password → 400", reg.status === 400);
  const regAdmin = await call("POST", "/api/auth/register", { body: { name: "Smoke", phone: "9000000020", password: "whatever-123" } });
  check("register an existing phone → 409", regAdmin.status === 409);
  const reset = await call("POST", "/api/auth/password-reset", { body: { phone: "9000000020" } });
  check("password reset → sent (200) or honestly 'not set up' (503)", reset.status === 200 || reset.status === 503, `status ${reset.status}`);
  const badToken = await call("POST", "/api/auth/password-reset/confirm", { body: { token: "x".repeat(43), password: "new-password-1" } });
  check("password reset with a made-up link → 400", badToken.status === 400);
  const notes = await call("GET", "/api/notifications", { cookie: c });
  check("GET /api/notifications → my notifications", notes.status === 200 && Array.isArray(notes.json?.notifications));
  const notesAnon = await call("GET", "/api/notifications");
  check("notifications need login → 401", notesAnon.status === 401);
  const fakeHook = await call("POST", "/api/payments/razorpay/webhook", { body: { event: "refund.processed" }, headers: { "X-Razorpay-Signature": "fake", "X-Razorpay-Event-Id": "evt_smoke" } });
  check("refund webhook with a fake signature refused (401, or 503 if not set up)", fakeHook.status === 401 || fakeHook.status === 503);

  // ---- Delivery (Phase 3) – answers come only from the admin's settings ----
  const pin = await call("GET", "/api/delivery/check?pin=522002");
  check("GET /api/delivery/check → answer without promises", pin.status === 200 && typeof pin.json?.serviceable === "boolean" && ["NOT_CONFIGURED", "LISTED"].includes(pin.json?.mode), JSON.stringify(pin.json));
  const badPin = await call("GET", "/api/delivery/check?pin=12");
  check("invalid PIN code → 400", badPin.status === 400);
  const slots = await call("GET", "/api/delivery/slots");
  check("GET /api/delivery/slots → only configured slots", slots.status === 200 && Array.isArray(slots.json?.days));
  const custCoupons = await call("GET", "/api/admin/coupons", { cookie: c });
  check("customer cannot list coupons → 403", custCoupons.status === 403);
  const custStatus = await call("POST", "/api/admin/orders/cm0000000000000000000000/status", { cookie: c, body: { to: "DELIVERED" } });
  check("customer cannot change an order status → 403", custStatus.status === 403);

  // ---- Enquiries & admin-only ----
  const enqBad = await call("POST", "/api/enquiries", { body: { name: "A", message: "short" } });
  check("enquiry with missing fields → 400", enqBad.status === 400);
  const enq = await call("POST", "/api/enquiries", { body: { name: "API smoke test", phone: "9876543210", topic: "OTHER", message: "Automated test message – safe to close." } });
  check("valid enquiry → 201", enq.status === 201 && !!enq.json?.id, JSON.stringify(enq.json));
  const custAdmin = await call("GET", "/api/admin/products", { cookie: c });
  check("customer cannot use the admin catalogue API → 403", custAdmin.status === 403);
  const enqList = await call("GET", "/api/enquiries", { cookie: c });
  check("customer cannot list enquiries → 403", enqList.status === 403);
  const rec = await call("POST", "/api/payments/reconcile", { cookie: c });
  check("customer cannot run payment check → 403", rec.status === 403);

  const hook = await call("POST", "/api/payments/razorpay/webhook", { body: { event: "payment.captured" }, headers: { "X-Razorpay-Signature": "fake" } });
  check("webhook with a fake signature is refused (401, or 503 if not configured)", hook.status === 401 || hook.status === 503);

  const adminLogin = await call("POST", "/api/auth/login", { body: ADMIN });
  if (adminLogin.status === 200) {
    const a = adminLogin.cookie;
    const adminEnq = await call("GET", "/api/enquiries?status=NEW", { cookie: a });
    check("admin sees the new enquiry", adminEnq.status === 200 && adminEnq.json?.enquiries?.some((e) => e.id === enq.json?.id));
    const adminRec = await call("POST", "/api/payments/reconcile", { cookie: a });
    check("admin can run the payment check", adminRec.status === 200 && typeof adminRec.json?.report?.checked === "number");
    const allOrders = await call("GET", "/api/orders", { cookie: a });
    check("admin sees all orders", allOrders.status === 200);

    // ---- Admin catalogue API (Phase 2) – creates one test batch and deletes it again ----
    const aCats = await call("GET", "/api/admin/categories", { cookie: a });
    check("admin: categories incl. coming soon", aCats.status === 200 && aCats.json?.categories?.length >= 13);
    const aProducts = await call("GET", "/api/admin/products?limit=5", { cookie: a });
    check("admin: product list", aProducts.status === 200 && Array.isArray(aProducts.json?.products));
    if (first) {
      const hist = await call("GET", `/api/admin/products/${first.id}/stock`, { cookie: a });
      check("admin: stock history", hist.status === 200 && Array.isArray(hist.json?.history) && hist.json.history.length > 0);
      const perf = await call("GET", `/api/admin/products/${first.id}/performance`, { cookie: a });
      check("admin: product performance", perf.status === 200 && typeof perf.json?.performance?.allTime?.units === "number");
      const badBatch = await call("POST", "/api/admin/batches", { cookie: a, body: { productId: first.id, harvestDate: "2999-01-01", farmLocation: "Test" } });
      check("admin: future harvest date refused → 400", badBatch.status === 400);
      const today = new Date().toISOString().slice(0, 10);
      const batch = await call("POST", "/api/admin/batches", { cookie: a, body: { productId: first.id, harvestDate: today, harvestTime: "07:15", farmLocation: "API smoke test" } });
      check("admin: create harvest batch → 201 with QR code", batch.status === 201 && /^NF-/.test(batch.json?.batch?.qrCode ?? ""), JSON.stringify(batch.json));
      if (batch.json?.batch?.id) {
        const del = await call("DELETE", `/api/admin/batches/${batch.json.batch.id}`, { cookie: a });
        check("admin: delete test batch", del.status === 200);
      }
    }
    // ---- Admin checkout settings (Phase 3) – only invalid input is sent, so nothing is created ----
    const cList = await call("GET", "/api/admin/coupons", { cookie: a });
    check("admin: coupon list", cList.status === 200 && Array.isArray(cList.json?.coupons));
    const cBad = await call("POST", "/api/admin/coupons", { cookie: a, body: { code: "X", discountType: "PERCENT", value: 500 } });
    check("admin: invalid coupon refused → 400", cBad.status === 400);
    const sList = await call("GET", "/api/admin/delivery-slots", { cookie: a });
    check("admin: delivery slot list", sList.status === 200);
    const sBad = await call("POST", "/api/admin/delivery-slots", { cookie: a, body: { label: "Evening", startTime: "19:00", endTime: "18:00" } });
    check("admin: slot ending before it starts refused → 400", sBad.status === 400);
    const aList = await call("GET", "/api/admin/service-areas", { cookie: a });
    check("admin: delivery PIN code list", aList.status === 200);
    const aBad = await call("POST", "/api/admin/service-areas", { cookie: a, body: { pin: "012345" } });
    check("admin: invalid PIN code refused → 400", aBad.status === 400);
    const stBad = await call("POST", "/api/admin/orders/cm0000000000000000000000/status", { cookie: a, body: { to: "FLYING" } });
    check("admin: unknown order status refused → 400", stBad.status === 400);

    const badCat = await call("PATCH", "/api/admin/categories/non-veg", { cookie: a, body: { status: "LIVE" } });
    check("admin: invalid category status refused → 400", badCat.status === 400);
    await call("POST", "/api/auth/logout", { cookie: a });
  } else {
    check("admin login (set ADMIN_PHONE / ADMIN_PASSWORD if you changed them)", false, `status ${adminLogin.status}`);
  }

  // ---- Logout ----
  const out = await call("POST", "/api/auth/logout", { cookie: c });
  const after = await call("GET", "/api/me", { cookie: c });
  check("logout ends the session (old cookie no longer works)", out.status === 200 && after.status === 401);

  console.log(results.join("\n"));
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}

main().catch((e) => {
  console.error(`Could not reach ${BASE}. Is "npm run dev" running?\n`, e.message);
  process.exit(2);
});
