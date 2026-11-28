# Phase 7 – end-to-end integration testing (27 Nov 2026)

**Result: all integration tests pass after 3 fixes (details in section 5).**

## 1. How the parts connect (what was analysed)

```
Browser (React client components: header, listing, cart, checkout, address book, login / register)
   │  server actions (src/lib/actions/*)          │  JSON API (src/app/api/*)
   ▼                                              ▼
Server logic: checkout.ts (prices, stock, coupon, slot, wallet checks) → orders.ts (save orders, stock, wallet,
   cancel) → fulfil.ts (turns a verified payment into an order) → refunds.ts → inventory.ts (stock + history)
   │                                   ▲
   ▼                                   │ webhook (signed) / reconcile (asks Razorpay)
Database (Prisma: 31 tables)        Razorpay (orders, payments, refunds)
   ▲
Server-rendered pages: orders, order confirmation, wallet, farmer, delivery, admin dashboard
```

Money and stock are only ever changed on the server, inside database transactions, using database prices.
An online order is saved only after the payment is verified (signature, webhook or Razorpay lookup).

## 2. Integration risks found while reading the code (each one is tested below)

| # | Risk | Where |
|---|------|-------|
| R1 | A payment captured by Razorpay *after* our 24-hour "expired" mark would be ignored – money taken, no order, no refund. | fulfil.ts / reconcile.ts |
| R2 | Cancelling an order while a part refund to the bank is still pending could refund the pending part twice. | orders.ts cancel |
| R3 | After a lost network answer, pressing "Place order" again re-opens the payment window without first asking Razorpay whether the first payment already went through. | shop.ts repeatResult |
| R4 | The website treats a verified Razorpay signature as "paid". This is only safe when **Automatic capture** is on in the Razorpay dashboard. | setup |
| R5 | The `.env` on the PC is the Phase 1 version: it has no webhook secret line and an old comment about "DEMO payments". | setup |
| R6 | Earlier browser tests used stand-ins for the server, so the real screens had never talked to the real server code. | tests |

## 3. Test plan

| Area | How it is tested |
|---|---|
| 1 Frontend ↔ backend | **Live browser tests**: the real screens run in Chromium and call the real server actions through a small bridge; the real checkout engine, order engine and database rules answer. Phone (375 px) and desktop (1280 px). |
| 2 Backend ↔ database | Every scenario ends with the **database consistency check** (below). |
| 3 Registration / login | Register API + page, duplicate phone, wrong password, rate limit, logout, blocked account, session expiry. |
| 4 Products / categories | Admin and farmer add / edit / archive; the shop, search and checkout see the change at once. |
| 5 Search and filters | Real catalogue from the database: search words, category, farmer, price sort, in-stock filter (browser). |
| 6 Cart and checkout | Browser: add, change, remove, address, coupon, cash on delivery, online payment. |
| 7 Payment gateway | Razorpay **test-key** flow: order created on the server for the server's amount, signature verified, wrong signature refused. |
| 8 Webhooks | Signed events (captured, order.paid, failed, refund.processed / failed), bad signature, repeated events, events arriving before / after the browser. |
| 9 Orders | Customer → farmer → delivery → delivered; order pages, notifications and admin all show the same state. |
| 10 Inventory | Stock goes down once per order, back once per cancel; history always adds up. |
| 11 Admin dashboard | Admin pages show the real orders / payments / refunds from the journeys; staff limits hold. |
| 12 Delivery | Assign, release, pick up, deliver; cash collected; another partner can't touch it. |
| 13 Coupons | Limits, per-customer limits, released when the whole order is cancelled. |
| 14 Refunds / cancellation | Wallet and bank refunds, part refunds, failed refunds, retry, cancel rules by status. |
| 15 Mobile / desktop | Live browser journeys at 375 px and 1280 px. |
| Payment success / failure | success, declined, window closed, signature forged, amount changed while paying. |
| Duplicate payment prevention | double click, network retry, browser + webhook + reconcile racing for the same payment. |
| Simultaneous purchases | many customers checking out at the same time; last-item race. |
| Unauthorized access | other customers' orders, admin APIs and actions, farmer / delivery scope. |
| Network failures | answer lost after the server saved the order; Razorpay down when starting, refunding or checking. |
| Error handling | friendly messages, nothing half-saved (transactions roll back). |

**Database consistency check** (run after every scenario): stock = stock history; wallet balance = wallet history;
order totals = items + charges − discount; paid / refunded amounts never negative or above what was paid;
coupon use counts = redemptions; every paid online payment has its orders and the same amount; processed refunds
add up on the payment and the order; every order's last history line matches its status.

## 4. Limits (said plainly)

- No internet here, and the PC's `.env` has no Razorpay keys, so **real Razorpay sandbox transactions could not be
  made**. Payments are tested against a stand-in that answers exactly like Razorpay's test mode (same URLs, amounts in
  paise, real HMAC-SHA256 signatures with test keys). Nothing is ever marked paid without a valid signature.
- The database is an in-memory copy that enforces the real schema rules. The PC's project has no database file yet,
  so no project data was touched.
- Test data is the project's own clearly labelled **sample** data, only inside the throwaway test database.

## 5. Results

### New Phase 7 tests
| Suite | What it does | Before fixes | After fixes |
|---|---|---|---|
| End-to-end server journeys (31 scenarios) | Real actions, API routes, webhook, stuck-payment check, admin pages; database consistency check after every scenario | 23 / 30 (3 real bugs, 4 knock-on failures) | **31 / 31** |
| Live browser journeys (11) | Real screens in Chromium talking to the real server code; desktop 1280 px and phone 375 px | – | **11 / 11**, 0 browser errors, 0 server errors |

### Earlier suites, run again after the fixes
Unit 52/52 · catalogue 20/20 · checkout 32/32 · online payment window 7/7 · Phase 4 22/22 · security 10/10 ·
Phase 6 admin 8/8 · browser 18/18 + 15/15 · page rendering 64/64 (empty shop and sample data) · type check 0 errors ·
browser code check: no server code or secret settings reachable.

### Bugs found and fixed
| # | Bug (confirmed by a failing test) | Fix |
|---|---|---|
| R3 | Customer paid, the connection dropped before the website heard back; pressing "Place order" again **opened the payment window a second time** – a risk of paying twice. | `src/lib/actions/shop.ts`: before re-opening, the server asks Razorpay about the earlier payment. Captured → the order is saved and shown. Bank still confirming → "wait and check My orders". Razorpay unreachable → no window, same message. |
| R1 | A payment Razorpay captured **after** our 24-hour "expired" mark was ignored by the webhook: **money taken, no order, no refund**. | `src/lib/fulfil.ts`: an EXPIRED payment can still be claimed, so it becomes an order (or a full wallet refund if the order can no longer be made). |
| R2 | Cancelling an order while a part refund to the bank was still pending **refunded that part twice** (₹173 back for a ₹158 order). | `src/lib/orders.ts`: the cancel refund leaves out refunds already on their way. If Razorpay later fails that pending refund, the admin retries it or moves it to the wallet. |

### Setup items (no code change)
- R4: turn on **Automatic capture** in the Razorpay dashboard (now in `docs/PAYMENTS-AND-ADMIN.md`).
- R5: the PC's `.env` is the Phase 1 version – copy the missing lines from `.env.example` (webhook secret and others).
- R6: the new live browser tests close this gap.

### Database consistency
After every scenario and at the end (24 orders, 18 payments, 4 refunds, 65 stock movements, 8 wallet entries,
11 webhook events, 21 admin log lines) the check found **no problems**: stock = stock history, wallet = wallet history,
order totals add up, nothing refunded twice, coupon counts match, every paid payment has exactly its orders.
Before the R2 fix the same check caught the over-refund on its own.
