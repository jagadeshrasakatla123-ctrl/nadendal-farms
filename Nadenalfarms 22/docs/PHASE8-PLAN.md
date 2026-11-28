# Phase 8 – business automation and AI (plan, 27 Nov 2026)

**Status:** modules 1–5 done and tested (see [AUTOMATION.md](AUTOMATION.md)); modules 6–10 next, after your review.

Decisions (from you): keep SQLite but make everything **PostgreSQL-ready**; AI engine = **Claude API with a built-in
fallback**; loyalty uses **starting rules you can change**; build **modules 1–5 first**, then review.

## What already exists (reused, not rebuilt)
| Module | Already there | What Phase 8 adds |
|---|---|---|
| 1 Search & filters | Search with ranking (name, tags, category, description), filters (category, subcategory, price, stock, organic, weight, unit), sorting, filters kept in the link, search suggestions | Typo tolerance ("tomatos", "onoin") with "Did you mean…", sort by **best selling** (real orders) and **biggest discount**, filter by **farmer** and **on offer**, a log of searches that found nothing (no customer names stored) for the admin, and search that works the same on PostgreSQL |
| 2 Recommendations | Related products on the product page (same category) | "Frequently bought together" and "Customers also bought" learned from real orders, "Buy again" from the customer's own orders, best sellers; only real, in-stock products; falls back to same category / same farmer when there are not enough orders yet |
| 3 Loyalty points | Wallet | Points ledger, earn on delivery, spend at checkout, take back on cancel / refund, expiry, owner-editable rules |
| 4 Coupons & promotions | Percent / flat coupons with limits and dates | Free-delivery coupons, first-order-only, coupons for one category, automatic offers (no code), coupon performance report |
| 5 Inventory automation | Stock history, low-stock badge, stock never below zero | Low-stock alerts to farmer and admin, per-product alert level, "days of stock left" from real sales, "Notify me when back in stock" for customers |
| 6–10 | Delivery (Phase 6), reports, customers list, notifications (Phase 4) | Planned for the next round, after your review of 1–5 |

## How the AI parts work (simple English)
- **Recommendations (module 2)** are learned from real orders: "people who bought X also bought Y". This is fast,
  free, and can only ever suggest products that really exist. No customer details leave the server.
- **The shopping assistant (module 10, next round)** will use Claude when `ANTHROPIC_API_KEY` is in `.env`. Claude
  is only given product data from the database and the customer's question – never names, phones or addresses –
  and must answer only from that data. Without a key, a built-in assistant answers using the same search engine.

## Order of work (each module tested before the next)
1. Search & filters → 2. Recommendations → 3. Loyalty → 4. Coupons & promotions → 5. Inventory automation →
report to you → 6–10.

## Rules kept
No fake data · no existing feature removed · secrets only on the server · every input checked · role checks on every
action · money and points changed only inside database transactions · tests for every module.
