# Phase 8 – business automation (modules 1–5 of 10)

Built and tested on 27 Nov 2026. Modules 6–10 (delivery management upgrades, advanced sales analytics, customer
relationship management, automated notifications, AI shopping assistant) are planned for the next round – see
[PHASE8-PLAN.md](PHASE8-PLAN.md). Nothing in this file is a placeholder: everything listed here works and is tested.

**After updating the code, run `npm run db:push` once.** All database changes add new columns or tables;
nothing existing is removed.

## 1. Search and filters
- **Typo help:** "tomatos" finds Tomatoes and the page says "Showing results for 'tomatoes'". Corrections only use words
  that exist in your catalogue (product names, tags, categories). Short words are only compared with whole words
  (a short word is never stretched into a longer one), and words for a *coming soon* section (chicken → Non-Veg) are never corrected.
- **New sorts:** *Best Selling* (units sold in the last 30 days of real, not-cancelled orders – customers only see the
  order, never the numbers) and *Biggest Discount*.
- **New filters:** *Farmer* and *On offer (below MRP)*. Like the other filters they are kept in the page link.
- **Search log for the owner:** Admin → Reports → "What customers searched for": most searched words, searches that
  found nothing (products customers want but can't find) and typos the shop fixed. Only the words and the number of
  results are saved – never who searched, never an IP address.
- **Product API:** `/api/products` also takes `sort=popular`, `farmer=<id>`, `onOffer=1`, and returns `didYouMean`
  when nothing matched. Bug fixed: `sort=discount` used to sort only inside each page.
- **PostgreSQL-ready search:** `src/lib/dbText.ts` makes every search ignore upper / lower case on PostgreSQL too.

## 2. Recommendations (learned from real orders)
- **Product page:** "Frequently bought together" – only when at least **2 different customers** bought the two
  products in the same checkout (so a suggestion can never reveal what one person bought).
- **Cart page:** "Customers also bought"; with no such orders yet, "Popular right now" (real best sellers), labelled
  honestly. Never suggests what is already in the cart.
- **Home page:** "Buy again" for signed-in customers – their own earlier products that are on sale now.
- Only products that are switched on and in stock are suggested. Cancelled orders don't count. Only product ids leave
  the server. API: `GET /api/recommendations?product=<id>` / `?cart=<id>,<id>` / `?buyAgain=1`.
- Why not an AI model here: learning from orders is instant, free and can only point at real products. The Claude API
  is planned for the shopping assistant (module 10).

## 3. Loyalty points – STARTING RULES, TO CONFIRM
| Rule | Starting value | Where to change |
|---|---|---|
| Earn | 1 point per ₹100 of items (after discounts), when the order is **delivered** | Admin → Settings → Reward points |
| Value | 1 point = ₹1 off items (never the delivery charge) | same |
| Expiry | 12 months after earning; oldest points are used first | same |
| On / off | on | same |

- Checkout shows **"Use my reward points"** when the customer has points; the bill and receipt show a
  "Reward points (N)" line. Works with cash on delivery, wallet and online payment (Razorpay is asked only for the rest).
- **Cancel** gives the points back (once, at least 30 more days to use them). A **refund after delivery** takes back
  the points that money earned (never below zero).
- Points change only inside the same database transaction as the order, so two checkouts can never spend the same
  points, and if points vanish while someone is paying online, the paid money goes to their wallet.
- Customers see everything on **/rewards** (linked from Account): balance, points expiring within 30 days, history.

## 4. Coupons and promotions
- New coupon options in Admin → Offers & coupons: **Free delivery**, **First order only** (cancelled orders don't
  count), **one category only** (only that category's items count for the minimum and the discount).
- **Automatic offers:** tick "Automatic offer (no code)" and write a short description. It applies by itself when it
  fits the cart; if several fit, the biggest saving wins. A code the customer types replaces it (one per order).
- **Report per coupon** (from real orders): uses, different customers, money saved by customers, sales of those orders,
  and uses given back by cancellations.

## 5. Inventory automation
- **Low-stock alerts:** when stock falls to the alert level (default 10, or the product's own level set in Admin →
  Inventory → *Alert at*), the farmer and the owner get a message – once, and again only after stock went back above
  the level. Sold out says so.
- **Selling speed:** Admin → Inventory shows "~X/day · ~Y days left" and "Add N for a week", from the last 14 days of
  real orders. "Low / out of stock" uses each product's own level.
- **"Notify me when it's back"** on sold-out product pages (customers only; guests are asked to log in). When stock is
  added – or a cancelled order brings it back – each waiting customer gets one message. The inventory table shows how
  many customers are waiting.
- Bug fixed while testing (cart): after removing an item or "Clear cart", the item could come back if the page was
  reloaded within about a second. Removals are now saved to the account straight away.

## Database changes (all additive)
`SearchLog`, `LoyaltyTransaction`, `StockAlert` (new tables) · `User.loyaltyPoints` · `Order.pointsUsed /
pointsDiscount / pointsReturned / pointsEarned / pointsTakenBack` · `Coupon.firstOrderOnly / categoryId / autoApply`
(+ type `FREE_DELIVERY`) · `Product.lowStockAt / lowStockAlertedAt`. `Order.discount` now means coupon **plus** points
(`pointsDiscount` shows the points part); the Reports tile is renamed "Discounts (coupons & points)".

## Tests (evidence)
Unit 79 / 79 · Phase 8 server checks 24 / 24 · live browser journeys (real screens ↔ real server code, phone and
desktop) 16 / 16 · older browser suites 15 / 15 and 18 / 18 · all earlier suites pass (catalogue 20, checkout 32,
online 7, Phase 4 22, security 10, Phase 6 8, Phase 7 31) · 69 pages load (empty shop and sample data) · 0 pages wider
than a phone screen · no server code or secret settings reachable from the browser · the database consistency check
(stock, wallet, points, orders, payments, coupons) passes after every scenario.
