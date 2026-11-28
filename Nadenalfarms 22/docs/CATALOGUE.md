# Nadendla Farms – Product catalogue (Phase 2)

How products, categories, stock and harvest batches work, and how the future admin screens will manage them.

## 1. Getting the database ready (on your PC)

```
npm install            # first time only (also prepares the database code)
npm run db:setup       # creates the tables, the 13 categories and the test logins – NO products
npm run dev            # http://localhost:3000
```

The shop starts **empty and honest**: no made-up products or prices. Products appear when a farmer adds
them (log in as the farmer → Farmer panel → *Add new product*) or through the admin API.

**To test with sample data instead:** `npm run db:setup:demo`. This adds 22 sample products (including a
second pack size of tomatoes), some "Coming soon" and "Temporarily unavailable" items, two subcategories and one
sample harvest batch (`/trace/NF-SAMPLE-001`). Every sample product shows a **Sample** tag, and a yellow
bar at the top of the shop appears automatically while any sample product exists.

> Both commands **erase** the database. If `db:setup` complains about existing data after an update,
> run `npm run db:reset` (also erases everything).

The database is SQLite (`prisma/dev.db`, set by `DATABASE_URL` in `.env`). No other configuration is
needed for the catalogue. For the live site, switch to PostgreSQL (see `docs/BACKEND.md` §4).

## 2. Categories

* Stored in the **Category** table. The first time the site starts with an empty table, it fills in the
  client's list (`src/lib/defaultCategories.mjs`): Vegetables, Leafy Vegetables, Fruits, Grains, Pulses,
  Flowers, Eggs, Dry Fruits, Seeds, Spices, Honey, plus **Non-Veg** as *Coming soon*. Nadendla Farms does not sell dairy: no dairy category exists, and one cannot be created.
* Each category has a **status**:
  * `ACTIVE` – on sale;
  * `COMING_SOON` – shown with a badge, nothing can be bought (even if products exist, they stay hidden and checkout refuses them);
  * `HIDDEN` – not shown at all.
* **Switching a category on later** needs no code change, only a status change, e.g. with the admin API:
  `PATCH /api/admin/categories/non-veg` with `{ "status": "ACTIVE" }`.
* **Subcategories** (e.g. Grains → Millets) are optional and created by the admin. The client has not
  defined any yet, so the real setup creates none. When they exist, they appear as a filter on the category page.
* Categories are never deleted (old products and orders keep pointing to them); hide them instead.

## 3. Products

Every product has: id, **link name (slug)**, optional **SKU**, name, description, category, optional
subcategory, price, original price (MRP), unit text ("500 g"), unit type and weight (read from the unit text
when not given), stock, **availability**, specifications (label + value pairs), photos (main + gallery),
tags, organic flag, ON/OFF switch, created and updated dates.

Nothing is filled in for the seller: no invented descriptions, specifications, stock or prices. Sections
without data are simply not shown.

**What customers see (availability):**

| Shown as | When | Can be bought? |
| --- | --- | --- |
| In stock | stock above 10 | yes |
| Low stock – "Only N left" | stock 1–10 (the real number) | yes |
| Out of stock | stock 0 | no |
| Coming soon | availability `COMING_SOON` | no |
| Temporarily unavailable | availability `UNAVAILABLE` | no |

These are worked out in one place (`stockStatus` in `src/lib/productRules.ts`) and used by the product cards,
the cart and the server, which **re-checks everything at checkout** (status, category, stock). An order can
never take more than the stock left, even if two people order at the same moment.

**Pack sizes (unit selection).** A 1 kg pack of the same tomatoes is its own product with its own price and
stock, linked to the main 500 g product (`parentId`). Customers see one card with "2 sizes", and choose the
size on the product page or in Quick view. Cart, checkout and orders work per pack size exactly as before.

**Deleting** a product hides it everywhere and removes it from carts, but keeps it in the database so past
orders still show what was bought.

## 4. Stock history

Every stock change is written to the **InventoryMovement** table with the reason, the stock after the
change, who made it and (for orders) which order:

`INITIAL` (product added) · `ORDER` (bought) · `CANCEL` (order cancelled, stock back) · `RESTOCK` (seller added) · `ADJUST` (seller corrected)

The farmer panel's stock updates, product edits, orders, cancellations and the admin API all go through
`src/lib/inventory.ts`, so the history always adds up to the current stock.

## 5. Photos

Main photo plus up to 12 gallery photos (**ProductImage** table). The product page has a swipeable gallery
with thumbnails and a full-screen preview; photos load lazily and are resized by Next.js. Products without a
photo show a clearly-labelled placeholder ("Photo coming soon"), never someone else's picture.
Uploads are checked by their real file type (JPG / PNG / WEBP, max 5 MB) and stored in `/uploads`
(move to cloud storage before going live – see BACKEND.md).

## 6. QR traceability (harvest batches)

Each harvest batch (**ProductBatch** table) has: batch id, product, harvest date, harvest time (optional),
farm location, origin details, quantity and a unique **QR code reference** such as `NF-7K2M9Q4H`.

* The QR printed on the pack should open **`https://<your-site>/trace/<QR code>`**.
* That page shows the product name, harvest date, harvest time, farm location and batch details – only from
  the real batch record. Unknown codes show "No record found". Nothing is generated.
* The product page lists its latest batches. A farm's location is shown only when the admin has **verified** the farmer.
* **Still to do:** printing the QR images (needs a QR-code package, e.g. `qrcode`, in the admin screens) and
  a farmer/admin screen to record batches. Until then, batches are added through the admin API.

## 7. Admin API (ready for the future admin screens)

All endpoints need an **admin login** (the same session cookie as the website) and refuse changes sent from
other websites. Answers are JSON: `{ "ok": true, ... }` or `{ "ok": false, "error": { "code", "message" } }`.

| Endpoint | Use |
| --- | --- |
| `GET /api/admin/categories` | All categories incl. hidden, with subcategories and product counts |
| `POST /api/admin/categories` | `{ "name": "Millet Snacks" }` → new category (starts `HIDDEN`) |
| `PATCH /api/admin/categories/:id` | `{ "status": "ACTIVE" }`, `{ "name": "…" }`, `{ "sortOrder": 15 }`, `{ "description": "…" }` |
| `POST /api/admin/subcategories` | `{ "categoryId": "grains", "name": "Millets" }` |
| `PATCH` / `DELETE /api/admin/subcategories/:id` | rename / reorder / delete (products keep their category) |
| `GET /api/admin/products?q=&category=&farmer=&status=on\|off&deleted=1` | list with search and filters |
| `POST /api/admin/products` | `{ "farmerId": "…", "name": "Toor Dal", "category": "pulses", "unit": "1 kg", "price": 140, "stock": 30, "description": "…", "specs": [{ "label": "Variety", "value": "…" }], "tags": ["dal"] }` |
| `GET` / `PATCH` / `DELETE /api/admin/products/:id` | read everything / change only the fields sent / delete |
| `GET` / `POST /api/admin/products/:id/stock` | history / `{ "stock": 25, "note": "Counted at the farm" }` |
| `POST /api/admin/products/:id/images` | form-data with `photo` (file) and optional `alt`, or JSON `{ "url": "https://…" }` |
| `DELETE /api/admin/products/:id/images?imageId=…` | remove a gallery photo |
| `GET /api/admin/products/:id/performance?days=30` | units sold and revenue (cancelled orders not counted) |
| `GET /api/admin/batches?productId=…` / `POST /api/admin/batches` | `{ "productId": "…", "harvestDate": "2026-11-27", "harvestTime": "06:30", "farmLocation": "Tenali", "quantity": 40 }` |
| `PATCH` / `DELETE /api/admin/batches/:id` | correct / remove a batch |

Every input is checked (`checkProductInput`, `checkCategoryInput`, `checkBatchInput` in
`src/lib/productRules.ts`): whole-rupee prices, MRP not below price, safe photo links, real dates,
no future harvests, unique SKU and QR codes, subcategory belongs to the category, pack sizes belong to the
same farmer.

## 8. Shop pages using the catalogue

* **Listing** (All products, category pages, search): filters for category, subcategory, price range,
  availability, product type (organic), weight and unit – all together – with sorting by price, name or
  newest, "Clear all filters", a filter sheet on phones, filters kept in the link, and 24 more cards
  loaded as you scroll.
* **Quick view** on every card; **View details** opens the product page.
* **Search**: product name, category, subcategory, tags and words in the description; suggestions while
  typing; recent searches on this device (can be removed); no-results help.

## 9. Known limits

* The shop loads the whole catalogue on each page (fast for hundreds of products). For many thousands,
  switch the listing pages to the paged `/api/products` endpoint.
* Search uses the database's simple text matching (case-insensitive on SQLite; add `mode: "insensitive"` when
  moving to PostgreSQL).
* Wishlists are kept in each customer's browser, so they are not counted in product performance yet.
