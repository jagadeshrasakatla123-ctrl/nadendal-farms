# Phase 7 – end-to-end integration testing (27 Nov 2026)

See **[INTEGRATION-TESTS.md](INTEGRATION-TESTS.md)** for the plan, the results and the 3 bugs fixed.
In short: 31 server journeys and 11 live browser journeys pass, and all earlier suites pass again.

---

# Testing update – Phase 6 admin dashboard (27 Nov 2026)

Same workspace and stand-ins as Phase 5 below. Everything from Phase 5 was run again after the Phase 6 changes.

| Suite | Result |
|---|---|
| Unit tests (`npm test`) – now including the staff permission rules | 52 / 52 |
| Phase 6 (integration): adding staff, owner-only actions refused for staff / farmers / customers, staff limited to their sections in forms **and** the admin API, permission changes take effect at once, turning a login off signs out, product add (validated) / archive / restore, pause orders blocks checkout and resuming works, no payment change without the payments permission, activity log has who / what / when and no passwords or links | 8 / 8 |
| Catalogue 20/20 · Checkout 32/32 · Online payment window 7/7 · Phase 4 22/22 · Security sweep 10/10 | all passed |
| Browser – catalogue 18/18 · cart & checkout 15/15 | all passed |
| Page rendering, empty shop and sample data – now including every admin section as owner and as a staff member with only "orders", filters, archived products, page past the end, a customer opening /admin (sent away) | 64 / 64 |
| Phone (375 px) and desktop (1280 px) layout of the admin sections | 0 pages wider than the screen |
| Browser code check | no server-only code or secret settings reachable |
| Type check | 0 errors |

Fixed while testing: the Coupons section crashed while loading (now loads normally); a page number past the end
showed nothing (now says "Past the last page" with a link back); "1 orders" wording on the overview.

---

# Testing report – Phase 5 (27 Nov 2026)

Where the tests ran: the build workspace (no internet). The database was an in-memory stand-in that enforces the
real schema rules (required fields, unique values, links between tables, rollback). Razorpay, Resend and MSG91 were
replaced by stand-ins that answer in their documented formats. **Nothing here replaces the checklist at the end,
which must be done on a computer with internet.**

## Results
| Suite | What it covers | Result |
|---|---|---|
| Unit tests (`npm test`) | rules, bill, coupons, slots, addresses, statuses, wallet rule, pre-order, signatures, validation, reports | 47 / 47 (also run on the client PC) |
| Catalogue (integration) | categories, products, pack sizes, stock history, batches, deletion, permissions | 20 / 20 |
| Checkout (integration) | addresses, cart, PIN codes, delivery charges, slots, coupons, COD, duplicate orders, stock, prices, statuses, wallet, pre-order | 32 / 32 |
| Online payment, developer test window | nothing saved before payment, fake "paid" refused, closed window, price change while paying | 7 / 7 |
| Phase 4 (integration) | sign-up, login, password reset, notifications, Razorpay test-key flow, signatures, webhooks, failed / duplicate events, refunds, admin-only | 22 / 22 |
| Security sweep | every admin API route × method as guest / customer / farmer / delivery (155 calls), cross-site requests, order privacy, webhook and payment signature edge cases, open redirect, uploads, cookies, blocked users, 10-buyer stock race | 10 / 10 |
| Browser – catalogue | filters, sort, search, quick view, pack sizes, product page, phone filter sheet | 18 / 18 |
| Browser – cart & checkout | cart, persistence, guest merge, addresses, coupon, one order per click, network retry, phone width, logout | 15 / 15 |
| Page rendering | every page, empty shop and sample data | 48 / 48 |
| Phone (375 px) and desktop (1280 px) layout, approximate styling | content wider than the screen | 0 pages (2 fixed) |
| Browser code check | server-only code or secret settings reachable from browser code | none |
| Type check | whole project | 0 errors |

## Bugs fixed in Phase 5
1. Wallet page on phones was 55 px wider than the screen (grid column grew to fit its content). Also hardened the
   same grid pattern on checkout, product listing, footer and home banner.
2. "2 sizes" button on product cards was 18 px tall – now at least 26 px (easier to tap).
3. Sales report showed a small bar for days with ₹0 sales.
4. Missing database indexes: order items by order and by product, payments by order ID (faster order pages,
   reports and refunds as data grows).
5. Security headers: added an enforced Content-Security-Policy for the safe parts (no plugins, no `<base>` tricks,
   no framing by other sites, forms only to this site and Razorpay), the full policy in report-only mode, and HSTS on
   the live (https) site.
6. Browser tab icon was a 512×512, 144 KB image – now a 192×192, 32 KB copy (the original logo files are unchanged).

## Performance
- Shop browser code (all shop pages together, minified): 352 KB, **104 KB gzipped** (of which React ≈ 189 KB
  minified). Next.js splits this per page, so each page loads less.
- Server-rendered HTML: 20–45 KB for shop pages.
- Product and logo images go through Next.js image optimisation (resized, AVIF / WebP, lazy-loaded below the fold).
- Lossless re-compression of the PNG logos saved under 1 % (they are already well compressed), so they were left alone.

## Security review – no serious issue found
Checked: input validation, role checks on every admin route, cross-site request guard, rate limits, scrypt passwords,
HttpOnly cookies, payment and webhook signatures (timing-safe), duplicate webhook events, amounts from the database
only, no secrets in browser code, no unsafe HTML, no raw SQL, open-redirect guard, upload type check by file bytes,
blocked users lose access at once.
Open points: full CSP is report-only until tested with Razorpay; `npm audit` (needs internet); live site must use
HTTPS and a strong `SESSION_SECRET`; SQLite is for development only – use PostgreSQL for the live site.

## Must be done on a computer with internet (not possible from the build workspace)
1. `npm install` → `npm run db:setup:demo` → `npm run build` (must finish without errors) → `npm run dev`.
2. `npm test` and `npm run test:api` (with the site running).
3. `npm audit` – report any high / critical warnings.
4. Look at the site on a real phone and desktop (the screenshots here used an approximate stylesheet).
5. Razorpay **test** keys in `.env`: pay with test UPI and test card, cancel the payment window once, make one payment
   fail, then cancel an order with `ONLINE_REFUND_TO="SOURCE"` and confirm the refund in the Razorpay dashboard. Open
   the browser console during payment: there should be no "Content-Security-Policy-Report-Only" warnings; if there
   are, send them to the developer before the policy is switched to enforced.
6. Lighthouse (Chrome DevTools → Lighthouse) on the home page and a product page, mobile setting.
