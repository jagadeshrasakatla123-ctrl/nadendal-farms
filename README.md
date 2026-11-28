# Nadendla Farms

Farm-to-customer marketplace. Built with Next.js, React, TypeScript, Tailwind CSS,
and a real database (Prisma + SQLite).

## Quick start in VS Code (Windows) – start here

**1. Install once**
- **Node.js 22 LTS** from https://nodejs.org (choose "LTS"). Version 22.6 or newer is needed – `npm test` uses a Node 22 feature.
  Check it in a terminal: `node --version` should print `v22.…` or higher.
- **VS Code** from https://code.visualstudio.com. When it asks, install the recommended extensions
  (Prisma, Tailwind CSS, ESLint – listed in `.vscode/extensions.json`).

**2. Extract and open**
- Right-click `Nadendla_Farms_Complete_Project.zip` → **Extract All…** → choose e.g. `C:\Users\<you>\Projects`.
- In VS Code: **File → Open Folder…** → pick the `Nadendla_Farms` folder (the one that contains `package.json`).
- Open a terminal inside VS Code: **Terminal → New Terminal**.

**3. Configure** – make your own settings file from the template:

    copy .env.example .env

Open `.env` and set `SESSION_SECRET` to any long random text (32+ characters). Everything else can stay empty
to start: payments, email and SMS then show as "not set up" and customers use cash on delivery.
`.env` holds your secrets – never share it or put it on GitHub (it is already in `.gitignore`).

**4. Install, create the database, run**

    npm install
    npm run db:setup:demo
    npm run dev

Open http://localhost:3000. `db:setup:demo` adds clearly-labelled **sample** products for trying the shop;
use `npm run db:setup` for an empty catalogue (categories and test logins only). Both **erase** the database.
Logins are in the table below. Stop the site with **Ctrl + C** in the terminal.

**5. Test**

    npm test

runs the automatic rule tests (no server needed). `npm run test:api` checks the API – run it in a second terminal
while `npm run dev` is running. Before going live, also run `npm run build` – it must finish with no errors.

**Product policy:** Nadendla Farms does not sell dairy. There is no dairy category, the admin cannot create one,
and if an older database still has a `dairy` category it is never shown or sold. You can set it to **Hidden** in Admin → Categories to tidy up.

## Project status (honest summary, Nov 2026)
**Finished and tested** (automatic tests in this project plus the developer's test runs – see `docs/INTEGRATION-TESTS.md`):
storefront, categories, search, product pages, cart, checkout (cash on delivery with advance, wallet, coupons,
delivery slots), orders and cancellation, refunds, accounts and password reset, farmer panel, delivery panel,
admin dashboard with staff permissions, inventory and QR traceability, reward points, recommendations,
low-stock and back-in-stock alerts (Phase 8 modules 1–5); Phase 10 batch 1: System health page and error log,
support requests with replies, customer feedback, "Delete my account", analytics and CSV reports. Pre-orders (book before harvest, 20% advance) and the first-order free-delivery rule (Nov 2026).

**Not finished yet – please read before going live**
- **Never built on a real computer yet.** `npm install` / `npm run build` have not been run here, so there is no
  `package-lock.json`. The first `npm install` on your PC creates it – keep that file.
- **Database:** development uses SQLite (a file). PostgreSQL is prepared but **not tested**: there are no migration
  files yet. To switch, change `provider` to `"postgresql"` in `prisma/schema.prisma`, set `DATABASE_URL` to your
  PostgreSQL address, then run `npm run db:migrate` (creates the first migration) and `npm run db:seed`.
- **Online payments (Razorpay):** built and tested with a test stand-in, **not yet with real Razorpay test keys**.
- **Email / SMS:** built, but not tried with real Resend / MSG91 accounts.
- **Photo uploads** are saved in the `uploads/` folder on the server – fine on one computer, but most cloud hosts
  delete such files; move them to cloud storage before going live.
- **Deployment (Phase 9):** only the review was done. No hosting, domain, HTTPS, scheduled jobs or monitoring are set up.
- **Phase 8 modules 6–10** (delivery automation, CRM, notification centre, AI assistant) are **not built**
  (basic analytics now exist – Phase 10).
- **Phase 10 still to do:** PostgreSQL switch + automatic backups + restore test (batch 2), SEO (sitemap, robots.txt,
  structured data), deployment, HTTPS and an outside uptime monitor. See [docs/OPERATIONS.md](docs/OPERATIONS.md).

## First-time setup (do this once)
Open a terminal in this folder and run:

    npm install
    npm run db:setup
    npm run dev

Then open http://localhost:3000

`npm run db:setup` creates the database file with the categories and test logins – **no products**.
Use `npm run db:setup:demo` instead to also add clearly-labelled **sample** products for testing.
Both erase the database, so run them again any time you want a fresh start.

**Already have a database from an older version?** Run `npm run db:push` to add the new tables (Phase 4 and Phase 6). If it complains
(the Phase 3 update changed the address and order tables), run `npm run db:reset` (erases the data) – or
`npm run db:setup:demo` for fresh sample data.

**Customer website pages, what is live and what is a placeholder:** see [docs/FRONTEND.md](docs/FRONTEND.md).
**Backend, API, environment variables, security and payments:** see [docs/BACKEND.md](docs/BACKEND.md).
**Cart, checkout, delivery, coupons, payments and order statuses:** see [docs/CHECKOUT.md](docs/CHECKOUT.md).
**Test results, bugs fixed and the checklist to run on your computer:** see [docs/TESTING.md](docs/TESTING.md).
**Razorpay, refunds, notifications and password reset:** see [docs/PAYMENTS-AND-ADMIN.md](docs/PAYMENTS-AND-ADMIN.md).
**Admin dashboard, team members (staff) and permissions:** see [docs/ADMIN.md](docs/ADMIN.md).
Tests: `npm test` (no server needed) and `npm run test:api` (with `npm run dev` running).

## Demo logins (phone / password)
| Who        | Phone       | Password     | Goes to         |
|------------|-------------|--------------|-----------------|
| Admin      | 9000000001  | admin123     | /admin          |
| Farmer     | 9000000002  | farmer123    | /farmer         |
| Delivery   | 9000000010  | delivery123  | /delivery       |
| Customer   | 9000000020  | customer123  | shop (₹500 sample wallet money only with db:setup:demo) |

## See your data
    npm run db:studio
Opens a page in your browser where you can see and edit every table.

## What's new: free delivery rule + pre-orders (Nov 2026) – details in [docs/CHECKOUT.md](docs/CHECKOUT.md) (sections 1 and 8)
- **Free delivery only on a customer's first order of ₹299 or more.** Every later order pays ₹29. Cart, checkout and all
  website texts follow `FREE_DELIVERY_FIRST_ORDER_ONLY` in `src/lib/rules.ts`.
- **Pre-orders are open:** farmers / admin open a product for pre-order in its Edit form; customers book on the product
  page with a **20% advance** (wallet or online) and pay **the rest in cash on delivery**. Cancel before the harvest, or
  harvest failed → **full advance back to the wallet**. Farmer panel and Admin → **Pre-orders**: *Harvest ready* turns
  bookings into normal orders. Customers see their bookings on **My pre-orders**.
- The "Pre-order – not available yet" box is gone from the checkout's payment step.
- **Run `npm run db:push` once** (new columns on PreorderRecord).

## What's new: Phase 10 operations, batch 1 (Nov 2026) – details in [docs/OPERATIONS.md](docs/OPERATIONS.md)
- **Admin → System health:** database check and speed, database size, failed payments / refunds / messages, error log.
  Server errors are saved automatically, with phone numbers, emails and keys removed.
- **Admin → Support** (was Messages): complaints, order questions and refund requests with statuses and replies;
  customers see replies on **My profile → My support requests**. Refunds are still done only with the refund button.
- **Feedback:** customers rate delivered orders (1–5 stars, seen by the team only).
- **Delete my account** (privacy): removes personal data, keeps orders without it; blocked while an order, refund or wallet money is open.
- **Reports:** all-time order stages, revenue trend, customer growth, stock levels, CSV downloads (daily orders, inventory, sales).
- **Fixed:** the My profile page asked the database for address fields that no longer exist and would have failed to open.
- **Run `npm run db:push` once** after updating (new tables and columns only – no data is removed).

## What's new: Phase 8 automation, modules 1–5 (Nov 2026) – details in [docs/AUTOMATION.md](docs/AUTOMATION.md)
- Smarter search (typo help, best selling, farmer / on-offer filters, owner's search report).
- Recommendations from real orders (frequently bought together, customers also bought, buy again).
- Reward points (starting rules to confirm in Admin → Settings), free-delivery / first-order / category coupons,
  automatic offers and a coupon report; low-stock alerts, days of stock left and "notify me when it's back".
- **Run `npm run db:push` once** after updating (new tables and columns only).

## Phase 7 integration testing (Nov 2026) – details in [docs/INTEGRATION-TESTS.md](docs/INTEGRATION-TESTS.md)
- End-to-end tests of the whole shop: register → search → cart → checkout → pay → farmer → delivery → refund → admin.
- 3 payment / refund safety fixes (no second payment window after a lost connection, late Razorpay payments always become
  an order or a refund, no double refund when cancelling during a pending part refund).
- **Before taking payments:** turn on *Automatic capture* in Razorpay and update your `.env` from `.env.example`.

## Phase 6 admin dashboard (Nov 2026) – details in [docs/ADMIN.md](docs/ADMIN.md)
- **14 sections:** overview, orders, products, categories, inventory, customers & partners, payments, delivery,
  offers & coupons, reports, messages, staff, settings and activity log – all from real records.
- **Team members (staff)** with their own login and only the sections the owner gives them; checked on the server.
- **Products:** add for a farmer, archive and restore; search, filters and pages everywhere.
- **Activity log** of every important admin change; **pause new orders** for holidays.

## Phase 4 backend & payments (Nov 2026) – details in [docs/PAYMENTS-AND-ADMIN.md](docs/PAYMENTS-AND-ADMIN.md)
- **Password reset** with a one-time link (by SMS / email once set up; the admin can make a link meanwhile).
- **Razorpay:** refunds back to UPI / card / bank (or to the wallet), refund webhooks, duplicate-event protection,
  failed-payment handling, payment method recorded.
- **Notifications** on the website for every order step; email (Resend) and SMS (MSG91) once their keys are added –
  never reported as sent unless the provider accepted them.
- **Admin dashboard:** sales report, orders (filter, search, move, refund), categories, inventory, people search,
  payments & refunds, delivery PIN codes, slots and coupons.

## Phase 3 cart & checkout (Nov 2026) – details in [docs/CHECKOUT.md](docs/CHECKOUT.md)
- **Cart:** add, remove, change quantity (type it or use + / −), clear, item and cart totals. Kept after a refresh;
  saved to the account when logged in and merged with the guest cart after login. Unavailable items are removed with a message.
- **Addresses:** name, mobile, house, street, area, landmark, city, state, PIN code, delivery instructions.
  Add / edit / delete / set default, with Indian PIN code and mobile checks.
- **Delivery:** the admin enters the PIN codes served (fee, free-delivery amount, minimum order, estimate per PIN) and
  delivery slots. Until then orders are taken as *Pending confirmation* and no delivery time is promised.
- **Order summary** worked out on the server only: items, coupon discount, delivery charge, slot charge, taxes and
  other charges (only when configured), total. Prices are re-checked the moment the order is saved.
- **Coupons** created by the admin: percentage or flat, minimum order, maximum discount, start / expiry date, usage limits.
- **Payments:** cash on delivery works now. Online payment (Razorpay) shows "not set up yet" until Phase 5.
  Statuses: Pending, Processing, Paid, Failed, Refunded, Partly refunded.
- **Order statuses:** Pending confirmation → Confirmed → Processing → Packed → Ready for dispatch → Assigned → Out for
  delivery → Delivered, plus Cancelled / Refund processing / Refunded – with a timestamped history.
- **No duplicate orders** from double clicks or network retries. **Order confirmation** page with a printable receipt.
- **Prepared for later phases:** pre-order fields and records (20% / 80% split shown), wallet rule setting, payment records. (Pre-orders went live in Nov 2026 – see the top of this file.)

## Phase 2 catalogue (Nov 2026) – details in [docs/CATALOGUE.md](docs/CATALOGUE.md)
- **Categories live in the database:** Vegetables, Leafy Vegetables, Fruits, Grains, Pulses, Flowers, Eggs,
  Dry Fruits, Seeds, Spices, Honey + Non-Veg *Coming soon* (Nadendla Farms does not sell dairy). Switch one on with a status change – no code.
- **Products** now have a link name, SKU, description, subcategory, specifications, weight, several photos,
  tags, pack sizes (500 g / 1 kg) and availability: In stock / Low stock / Out of stock / Coming soon / Temporarily unavailable.
- **Listing pages:** filters (category, subcategory, price, availability, type, weight, unit) that combine,
  5 sort orders, Clear all, phone filter sheet, Quick view, more cards load as you scroll.
- **Search:** names, categories, subcategories, tags and descriptions; suggestions; recent searches.
- **Product page:** photo gallery with preview, pack-size choice, specifications, verified origin, harvest batches.
- **Stock history** for every change; checkout refuses anything not available.
- **QR traceability:** harvest batches with real QR codes → `/trace/<code>`.
- **Admin API** (no admin screens yet) for products, categories, photos, stock, batches and sales figures.
- **No made-up data by default:** `db:setup` adds no products; `db:setup:demo` adds samples tagged "Sample".

## Phase 1 storefront (Nov 2026)
- **Original logo everywhere** (header, footer, login, browser-tab icon) – exactly as the client supplied it.
- **New pages:** All products, Saved addresses, Order confirmation, Wishlist, About, FAQ, Privacy, Terms,
  Cancellation & refund, Pre-orders, QR traceability (scanner + result page).
- **Categories followed the client's list** (replaced by the 11-category list in Phase 2). **Non-Veg** shows as *Coming soon* – nothing to buy. Dairy is not sold and was removed (product policy).
- **Header:** announcement bar, "Deliver to" PIN picker, wishlist, cart count. **Home:** a section for every category,
  Farm to home, QR traceability and Why shop with us.
- **Checkout:** coupon box and pre-order option shown as "not available yet" (no server logic for them yet). (Both are live now.)
- **Animations:** page fade-in, cart drawer slide, add-to-cart pop, toast messages, loading shimmer.
- A yellow bar says when sample products are shown (automatic since Phase 2).

## Earlier phase
- **Real photos** for every product (free Pexels photos). Farmers can replace them
  with a **live photo from their phone camera** in the Farmer panel.
- **Non-Veg section removed.** (Now back as a *Coming soon* category – see above.)
- **Database** – products, farmers, users, orders, wallet all saved for real.
- **Login / register** for customers, farmers and delivery boys.
- **Payments**
  - Pay online (UPI / card via Razorpay)
  - Pay from wallet
  - Cash on delivery (the advance % is a setting in `src/lib/rules.ts`; 0% since Phase 3)
- **Wallet** – add money (minimum ₹300). Refunds go here instantly.
- **Cancellation rules**
  - Customer can cancel while the order is *Placed* or *Accepted*.
  - Once the farmer presses **Start harvesting** → no cancellation.
  - Once the **delivery boy picks it up** → no cancellation.
- **Farmer panel** (/farmer): orders (accept → start harvesting → packed / reject),
  stock update, product edit (price, name, photo), **ON / OFF** switch, add products.
- **Delivery panel** (/delivery): pick up packed orders, deliver, collect COD cash.
- **Admin panel** (/admin): number of farmers, consumers, delivery boys; edit any
  farm product, stock and ON/OFF; approve farmers & delivery boys; see all orders.
- Pages refresh themselves every 15–30 seconds so stock and order status stay live.

## Online payments (Razorpay)
Without keys online payment is **switched off** – the checkout says so and customers pay cash on delivery.
(Developers can set `PAYMENTS_TEST_WINDOW="yes"` in `.env` for a labelled test window; never on the live site.)
For real payments (Phase 5), create a Razorpay account, then put your keys in `.env`:

    RAZORPAY_KEY_ID="rzp_test_..."
    RAZORPAY_KEY_SECRET="..."

Restart `npm run dev`. Use `rzp_test_` keys first, `rzp_live_` keys when you go live.

## Where things live
- `prisma/schema.prisma` – database tables
- `prisma/seed.mjs` – demo data
- `src/lib/rules.ts` – **all business rules in one place** (COD advance %, wallet rule, ₹300 minimum top-up,
  delivery fee, taxes, extra charges, order statuses and who may change them, cancellation rules).
  Change a number here and the whole app follows.
- `src/lib/checkoutRules.ts` / `src/lib/checkout.ts` – the bill, coupons, slots, addresses / the checkout engine
- `src/lib/orders.ts` – order, stock and refund logic
- `src/lib/actions/` – what happens when a button is pressed (login, checkout, farmer, admin…)
- `src/app/` – pages: `/`, `/login`, `/checkout`, `/orders`, `/wallet`, `/farmer`, `/delivery`, `/admin`
- `uploads/` – farmer photos (created automatically)

## Before going live (later phases)
- Switch SQLite → PostgreSQL (change 2 lines, see top of `schema.prisma`)
- Move photo uploads to cloud storage (Cloudinary / S3)
- Phone OTP login, SMS/WhatsApp order alerts
- Razorpay webhooks + live keys
