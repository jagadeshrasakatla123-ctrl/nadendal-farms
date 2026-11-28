# Nadendla Farms – Backend guide

The backend lives **inside the same Next.js project** (no separate server):

| Layer | Where | What it does |
| --- | --- | --- |
| Database | `prisma/schema.prisma` | Tables, via Prisma. SQLite in development, PostgreSQL for the live site |
| Business rules | `src/lib/rules.ts` | Fees, 20% COD advance, wallet limits, default categories, cancel rules |
| Catalogue rules | `src/lib/productRules.ts` | Stock status, units/weights, slugs, search, filters, sorting, input checks for products / categories / batches |
| Catalogue data | `src/lib/catalog.ts`, `catalogAdmin.ts`, `inventory.ts` | What customers see; adding / editing products, categories, photos, batches; stock history |
| Order engine | `src/lib/orders.ts` | Prices from the database, stock, refunds, order history |
| Payments | `src/lib/payments.ts`, `fulfil.ts`, `reconcile.ts` | Razorpay (TEST mode by default), webhook, stuck-payment check |
| Sessions & login | `src/lib/auth.ts`, `authFlow.ts`, `ratelimit.ts` | Database sessions, password hashing, rate limits |
| Input checks | `src/lib/validate.ts` | Every form and API body is checked here |
| Server actions | `src/lib/actions/*.ts` | What the website's buttons and forms call |
| REST API | `src/app/api/**/route.ts` | JSON endpoints (for the website, a future mobile app, and tests) |

---

## 1. Setup (development)

Needs Node.js **20.18+** (22.6+ to run the unit tests) and internet for the first install.

```
npm install          # also generates the Prisma client
npm run db:setup     # creates the database tables + categories + test logins, NO products (ERASES data)
                     # or: npm run db:setup:demo  – the same plus clearly-labelled SAMPLE products for testing
npm run dev          # http://localhost:3000
```

**Updating an existing development database** after pulling new code (keeps your data):
```
npm run db:push
```
> This update adds new tables (sessions, addresses, cart, order history, enquiries, rate limits) and new
> columns. Everyone has to **log in again once**, because login sessions moved into the database.

Other commands:

| Command | What it does |
| --- | --- |
| `npm run db:studio` | Browse and edit the data in your browser |
| `npm test` | Unit tests (validation, Razorpay signatures, money rules, catalogue rules) – no server needed |
| `npm run test:api` | API smoke test – needs `npm run dev` running with demo data |
| `npm run build` | Production build (type-checks everything) |
| `npm run db:migrate` / `npm run db:deploy` | Database migrations (see §4) |

Demo logins (from `prisma/seed.mjs`): admin 9000000001 / admin123 (or `ADMIN_PHONE` / `ADMIN_PASSWORD`),
farmer 9000000002–06 / farmer123, delivery 9000000010 / delivery123, customer 9000000020 / customer123.

---

## 2. Environment variables (`.env`)

All are read **on the server only**. No secret is ever sent to the browser. Copy `.env.example` to `.env`.

| Name | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | yes | `file:./dev.db` (SQLite) or a PostgreSQL URL |
| `SESSION_SECRET` | yes | 32+ random characters. Fingerprints login tokens. Changing it logs everyone out |
| `RAZORPAY_KEY_ID` | for online payments | Must start with `rzp_test_` (live keys are blocked, see below) |
| `RAZORPAY_KEY_SECRET` | for online payments | Server-only. Never put it in frontend code or `NEXT_PUBLIC_*` |
| `RAZORPAY_WEBHOOK_SECRET` | recommended | Secret you choose when creating the webhook in Razorpay |
| `RAZORPAY_ALLOW_LIVE` | no | `yes` only after the client gives verified live keys and approves going live |
| `CRON_SECRET` | no | 16+ characters; lets a scheduled job call `/api/payments/reconcile` |
| `ADMIN_PHONE`, `ADMIN_PASSWORD` | no | Admin account created by `db:seed` (instead of the public demo password) |

---

## 3. Database tables

| Table | Holds |
| --- | --- |
| `User` | Everyone who logs in. `role` CUSTOMER / FARMER / DELIVERY / ADMIN; `approved` (farmers & delivery need admin approval); `blocked` (cannot log in); wallet balance; farmer profile |
| `Session` | Logged-in devices. Only a fingerprint (HMAC) of the cookie token is stored |
| `RateEvent` | Attempts counted for rate limits (login, sign-up, contact form, checkout) |
| `Address` | Saved delivery addresses (max 10 per person, one default) |
| `CartItem` | Saved cart of logged-in people (follows them across devices) |
| `Category` | Shop categories. `status` ACTIVE / COMING_SOON / HIDDEN, name, description, order, perishable |
| `Subcategory` | Optional second level inside a category (created by the admin) |
| `Product` | Name, link name (slug), SKU, description, category, subcategory, price, MRP, unit, unit type, weight, stock, availability (AVAILABLE / COMING_SOON / UNAVAILABLE), specifications, main photo, ON/OFF, sample flag, harvest date, farmer, pack-size link (parentId), deleted date |
| `ProductImage` | Extra photos for the gallery |
| `ProductTag` | Tags per product (home-page sections and search) |
| `InventoryMovement` | Stock history: every change with reason (INITIAL / ORDER / CANCEL / RESTOCK / ADJUST), stock after, who, order |
| `ProductBatch` | Harvest batches for QR traceability: QR code, harvest date, time, farm location, origin details, quantity |
| `Order` | One per farmer per checkout (shared `groupId`); status, payment method, paid / due, address |
| `OrderItem` | Items with name and price copied at order time |
| `OrderEvent` | Tracking history: each step, when, and who (customer / farmer / delivery / admin) |
| `WalletTransaction` | Every rupee into or out of a wallet (TOPUP / PAYMENT / REFUND) |
| `Payment` | Online payments: CREATED → PAID / REFUNDED_TO_WALLET / FAILED / EXPIRED |
| `Enquiry` | Contact-form messages: NEW / READ / CLOSED |

Phase 4 added password reset, refunds, webhook event log and notifications – see [PAYMENTS-AND-ADMIN.md](PAYMENTS-AND-ADMIN.md).
Order status flow (Phase 3): `PLACED (pending confirmation) → CONFIRMED → HARVESTING (processing) → PACKED → READY_FOR_DISPATCH → ASSIGNED → OUT_FOR_DELIVERY → DELIVERED`, or `CANCELLED → REFUND_PROCESSING → REFUNDED`.
Who may make each step: `TRANSITIONS` in `src/lib/rules.ts`. Checkout tables (delivery areas, slots, coupons,
duplicate-order guard, pre-order records) and the full checkout flow: see [CHECKOUT.md](CHECKOUT.md).
Customers and farmers can cancel only while PLACED / CONFIRMED; the admin can cancel up to PACKED.
Cancelling puts the stock back and refunds what was paid to the customer's wallet.

---

## 4. Database migrations

* **Development (SQLite):** `npm run db:push` applies `schema.prisma` directly. Fine for a single developer.
* **Live site (PostgreSQL):** use real migrations so every change is recorded and repeatable:
  1. In `schema.prisma` set `provider = "postgresql"` and point `DATABASE_URL` to the PostgreSQL database.
  2. Create the first migration on a development copy: `npx prisma migrate dev --name init`
     (this writes `prisma/migrations/…/migration.sql` – commit it).
  3. On the server, on every deploy: `npm run db:deploy` (applies only new migrations; never erases data).
  4. For later schema changes: edit `schema.prisma` → `npm run db:migrate -- --name what_changed` → commit → deploy.

Migrations are not committed yet on purpose: SQL written for SQLite cannot run on PostgreSQL, so the
first migration should be generated once the live database type is chosen.

---

## 5. REST API

Every answer is JSON: `{ "ok": true, ... }` or `{ "ok": false, "error": { "code", "message" } }`.
Logged-in endpoints use the same `nf_session` cookie as the website (log in via `/api/auth/login`).
Requests that change data from a browser must come from this site (CSRF guard → 403).

| Method & path | Who | Description |
| --- | --- | --- |
| `GET /api/health` | anyone | Server + database check for uptime monitors: `status`, `database`, `databaseMs`, `uptimeSeconds`, payment mode (never keys). 503 when the database is down |
| `POST /api/errors` | this website | `{ message, path, digest? }` – browser errors for the error log, cleaned of personal data; 10 per 10 min per network (Phase 10) |
| `GET /api/categories` | anyone | Categories on sale (from the database) with product counts and subcategories, plus `comingSoon` |
| `GET /api/products` | anyone | Products on sale. Query: `category`, `subcategory`, `q` (name, description, tags, category, subcategory), `organic=1/0`, `inStock=1`, `availability`, `minPrice`, `maxPrice`, `unit`, `sort` (`price_asc`, `price_desc`, `name_asc`, `name_desc`, `newest`, `discount`), `page`, `limit` (≤100) |
| `GET /api/products/:slugOrId` | anyone | One product with description, specifications, pack sizes, verified origin, latest batches (404 if not on show) |
| `GET /api/farmers` | anyone | Approved farmers (no phone numbers) |
| `POST /api/auth/login` | anyone | `{ phone, password }` → sets session cookie. 5 wrong tries per phone / 15 min → 429 |
| `POST /api/auth/logout` | logged in | Ends this device's session |
| `GET /api/me` | logged in | Profile, wallet balance, saved addresses |
| `GET /api/cart` | logged in | Saved cart + server-priced quote |
| `PUT /api/cart` | logged in | `{ lines: { productId: qty } }` (≤50 lines, 1–99 each) |
| `GET /api/orders` | logged in | Orders you may see (customer: own; farmer: their farm; delivery: assigned + waiting; admin: all). Query `status`, `page`, `limit` |
| `GET /api/orders/:id` | logged in | One order with full tracking history (404 if not yours) |
| `POST /api/enquiries` | anyone | `{ name, phone?, email?, topic, message }` – 5 per hour per network |
| `GET /api/enquiries` | admin | Support requests and contact messages with replies (`?status=` NEW, READ, WAITING or CLOSED) |
| `POST /api/payments/razorpay/webhook` | Razorpay | Signed with `RAZORPAY_WEBHOOK_SECRET` |
| `POST /api/payments/reconcile` | admin or cron | Checks unfinished payments with Razorpay; also deletes error-log entries older than 90 days |
| `GET /api/uploads/:name` | anyone | Farmer photos |

**Admin catalogue API (Phase 2)** – admin login only; changes refused from other websites. Ready for the
future admin screens (no admin screens were built for these yet). Full field list: see `docs/CATALOGUE.md`.

| Method & path | Description |
| --- | --- |
| `GET / POST /api/admin/categories` | All categories (incl. hidden) with counts / create one (starts HIDDEN) |
| `PATCH /api/admin/categories/:id` | Rename, describe, reorder, or switch status – e.g. `{ "status": "ACTIVE" }` opens a Coming Soon category |
| `POST /api/admin/subcategories`, `PATCH / DELETE /api/admin/subcategories/:id` | Manage subcategories |
| `GET / POST /api/admin/products` | List (search, filter, include switched-off / deleted) / add a product |
| `GET / PATCH / DELETE /api/admin/products/:id` | Full record / change any field / delete (kept for old orders) |
| `GET / POST /api/admin/products/:id/stock` | Stock history / set the exact stock (recorded) |
| `POST / DELETE /api/admin/products/:id/images` | Upload a photo (or add an https link) / remove one |
| `GET /api/admin/products/:id/performance` | Units sold and revenue from real, non-cancelled orders |
| `GET / POST /api/admin/batches`, `PATCH / DELETE /api/admin/batches/:id` | Harvest batches for QR traceability |
| `GET /api/admin/reports/orders?date=YYYY-MM-DD` | CSV: one India-time day of orders (no phone or street address) – "reports" permission (Phase 10) |
| `GET /api/admin/reports/inventory` | CSV: every product with stock, alert level and status |
| `GET /api/admin/reports/sales?days=30` (7, 30, 90 or 365) | CSV: orders and sales per day |

Placing orders, paying, and all farmer / delivery / admin changes go through **server actions**
(`src/lib/actions/`), not the REST API, so the payment flow can never be skipped:

| File | Actions |
| --- | --- |
| `auth.ts` | `login`, `register`, `logout` |
| `shop.ts` | `previewCheckout`, `startCheckout`, `startTopup`, `confirmPayment`, `abandonPayment`, `cancelMyOrder` |
| `account.ts` | `updateProfile`, `changePassword`, `addAddress`, `deleteAddress`, `setDefaultAddress` |
| `cart.ts` | `loadCart`, `saveCart` |
| `enquiry.ts` | `submitEnquiry` |
| `farmer.ts` | `addProduct`, `updateProduct`, `updateStock`, `toggleProduct`, `advanceOrder`, `rejectOrder` |
| `delivery.ts` | `acceptDelivery`, `releaseDelivery`, `pickUpOrder`, `markDelivered` |
| `admin.ts` | `toggleApproval`, `toggleBlocked`, `toggleVerified`, `adminCancelOrder`, `adminReassignDelivery`, `setEnquiryStatus`, `runReconcile` |

---

## 6. Security measures

* **Passwords:** scrypt with a random salt; minimum 8 characters, not only digits. Same response and timing for "unknown phone" and "wrong password".
* **Sessions:** 256-bit random token in an HttpOnly, SameSite=Lax (Secure in production) cookie; the database stores only an HMAC fingerprint. Logout, password change (other devices) and blocking end sessions immediately.
* **Authorization:** every action/endpoint checks the role from the session; farmers only touch their own products/orders; delivery partners only their assigned orders; order look-ups return 404 when not allowed.
* **Rate limits:** login (5 wrong tries per phone, 30 per network, per 15 min), sign-up (10 per network per hour), contact form (5 per hour), checkout/top-up/password change.
* **Input validation:** all inputs checked in `validate.ts` (lengths, whole numbers, phone/PIN/email, cart limits). Prices always come from the database.
* **Money safety:** stock and wallet updates are atomic; a payment can only be turned into an order once; if the order fails after paying, the money goes to the wallet.
* **Uploads:** real file type checked from the first bytes (JPG/PNG/WEBP only), 5 MB max, random file names, served with `nosniff` and a sandbox policy; old photos deleted when replaced.
* **Headers:** `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`; `X-Powered-By` removed.
* **CSRF:** server actions are protected by Next.js; API routes that change data refuse requests from other websites.
* **Seed safety:** `db:seed` refuses to run when `NODE_ENV=production` (unless `ALLOW_SEED=yes`).

---

## 7. Payments (Razorpay) – TEST MODE

| `.env` | Mode | What happens |
| --- | --- | --- |
| no keys | demo | A labelled "TEST MODE" pop-up, no gateway, no money. Refused in production |
| `rzp_test_…` keys | test | Real Razorpay window in test mode (test cards / UPI). No real money |
| `rzp_live_…` keys | live | **Blocked** unless `RAZORPAY_ALLOW_LIVE="yes"` |

Flow: checkout creates a Razorpay order on the server → customer pays in the Razorpay window →
the server verifies the signature (`HMAC_SHA256(order_id|payment_id, key_secret)`) → `fulfilPayment`
creates the order. If the customer closes the page after paying, the **webhook** or the **stuck-payment
check** creates it instead. A payment is never turned into an order twice.

Setting up TEST mode:
1. Razorpay Dashboard (TEST mode) → API Keys → put `rzp_test_…` and its secret in `.env`.
2. Dashboard → Webhooks → Add: URL `https://<your-site>/api/payments/razorpay/webhook`,
   events `payment.captured`, `order.paid`, `payment.failed`, a secret of your choice → put it in `RAZORPAY_WEBHOOK_SECRET`.
   (Webhooks need a public HTTPS address; on a laptop use the admin "Check stuck payments" button instead.)
3. Optional: schedule `POST /api/payments/reconcile` every 15 minutes with header `x-cron-secret: <CRON_SECRET>`.

---

## 8. Testing

* `npm test` – 26 unit tests (all passing when written): input validation, cart cleaning, image type
  detection, Razorpay checkout and webhook signatures, delivery fee, COD split, cancel rules, default categories,
  stock status, units & weights, slugs, specifications, pack sizes, search, filters, sorting, product / category / batch input checks.
* `npm run test:api` – about 30 checks against the running site: public endpoints, filters, 404s, login
  and wrong password, session cookie, cart save/read/cleaning, CSRF block, order access, enquiries,
  admin-only endpoints, fake webhook refused, logout. Run on fresh sample data (`npm run db:setup:demo`).
  The contact form allows 5 messages per hour per network, so run it at most ~5 times an hour.

---

## 9. Pending integrations (not built – nothing pretends otherwise)

| Item | Why pending | Where it would go |
| --- | --- | --- |
| OTP phone verification, forgot password | Needs an SMS provider (e.g. MSG91) and budget | `authFlow.ts`, new `/api/auth/otp` |
| SMS / WhatsApp / email notifications | Needs a provider | after `recordEvent` in `orders.ts`; enquiries |
| Refunds to the original card/UPI | Client must choose the refund policy; needs Razorpay Refunds API | `orders.ts` `cancelOrderInternal` |
| Delivery zones / PIN-code check | Client must list delivery areas | new `Zone` table + checkout check |
| Coupons | Client must define offers | new `Coupon` table + `buildQuote` |
| COD cash settlement and farmer payouts | Client must define commission and payout rules | new ledger tables |
| Cloud photo storage | Most hosts delete local files | `uploads.ts` → S3 / Cloudinary |
| PostgreSQL + first migration, hosting, backups | Hosting not chosen | §4 |
| Full Content-Security-Policy | Must be tested with the Razorpay window | `next.config.mjs` |
| Live Razorpay | Client's verified live keys and written approval | `.env` + `RAZORPAY_ALLOW_LIVE` |
