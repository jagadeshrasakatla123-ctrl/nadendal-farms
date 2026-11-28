# Nadendla Farms – Customer website

This guide covers the shopping website customers use. Products, categories, stock, batches and the admin
catalogue API are in [CATALOGUE.md](CATALOGUE.md) (Phase 2). The farmer, delivery and admin panels and the
backend are described in [BACKEND.md](BACKEND.md).

## Pages

| Page | Address | What it shows |
| --- | --- | --- |
| Home | `/` | Announcement bar, hero, promo tiles, categories (with Coming Soon), Featured, Vegetables, Fruits, Farm to home + farmers, then one row per category on sale (Grains, Pulses, Flowers, Eggs, Dry Fruits, Seeds, Spices, Honey), QR traceability, Why shop with us. An empty shop shows one clear message instead of empty rows |
| All products | `/products` | Every product on sale, with filters (category, subcategory, price, availability, type, weight, unit), sorting, quick view |
| Categories | `/categories` | Categories from the database: 11 on sale + Non-Veg marked **Coming soon** (no dairy – not sold) |
| Category | `/category/<id>` | Products in one category. `/category/non-veg` shows a Coming Soon notice and no products |
| Product details | `/product/<slug>` | Photo gallery + preview, price, pack sizes, quantity, availability, description, specifications, verified origin, harvest batches, related products (old `/product/<id>` links redirect) |
| Search results | `/search?q=…` | Matches product names, categories, subcategories, tags and description words, best first; same filters as listings. "chicken" points to the Coming Soon section |
| Cart | `/cart` (phones) · side drawer (computers) | Change quantities, remove, bill with delivery fee, Continue shopping, Checkout |
| Log in / Register | `/login`, `/register` | Real accounts (see BACKEND.md) |
| Checkout | `/checkout` | 4 steps with a progress bar: address (add / edit / select), delivery (standard / scheduled slots), payment (COD / wallet / online when set up), review with coupon and server-priced bill – see CHECKOUT.md |
| Order confirmation | `/order-confirmation?group=…` | Order ID, date, customer, address, items, payment method + status, total, delivery info only when real, printable receipt |
| My orders / Order details | `/orders`, `/orders/<id>` | Live tracking, history, cancel, "Trace" per item |
| My profile | `/account` | Shortcuts, profile, password, log out |
| Saved addresses | `/account/addresses` | Add, delete, set default (up to 10) |
| Wallet | `/wallet` | Balance, add money (₹300 minimum), how it works, history with All / Money added / Payments / Refunds |
| Wishlist | `/wishlist` | Products saved with the heart button |
| Pre-orders | `/pre-order` | How pre-orders work and the rules, products open for pre-order (book on the product page), advance/remaining calculator |
| My pre-orders | `/preorders` | The customer's bookings: status, money, cancel (full advance back to the wallet) |
| QR traceability | `/trace`, `/trace/<code>` | Camera QR scanner (where the browser supports it) + type-the-code box; result page shows the real harvest batch for a QR code |
| About / FAQ / Contact | `/about`, `/faq`, `/contact` | |
| Policies | `/privacy-policy`, `/terms`, `/refund-policy` | **Drafts** – see "Before launch" |

## Where to change things

| To change… | Edit |
| --- | --- |
| Delivery fee, free-delivery limit, COD %, pre-order %, wallet limits | `src/lib/rules.ts` |
| Categories (names, order, Coming Soon / Active / Hidden) | the Category table – through the admin API (see CATALOGUE.md); the starting list is `src/lib/defaultCategories.mjs` |
| Phone, WhatsApp, email, address, hours, company story, legal details | `src/lib/site.ts` (empty = not shown / "to be provided") |
| The yellow "Sample data" notice | shows by itself only while sample products exist; wording in `demoNotice` in `src/lib/site.ts` |
| Colours and animations | `tailwind.config.ts` |

**Launching a Coming Soon category later:** change its status to `ACTIVE` (admin API:
`PATCH /api/admin/categories/non-veg` with `{ "status": "ACTIVE" }`). No code change; farmers can then add products to it.

## Logo rules

The site uses only the client's original logo: `public/brand/nadendla-farms-logo.png`, through
`src/components/Logo.tsx`. The untouched file the client sent is kept beside it
(`nadendla-farms-logo-original.jpg`). The only change was making the black corners **outside** the white
tile transparent. Never recolour, crop, stretch or redraw it. Browser-tab icons (`src/app/icon.png`,
`apple-icon.png`) are resized copies of the same artwork. Older logo files in `public/brand`
(horizontal, emblem, white) are no longer used.

## Shared pieces

| File | What it is |
| --- | --- |
| `components/ProductCard.tsx` | The one product card used everywhere |
| `components/kit/QuantityStepper.tsx` | ADD → − qty + (with a pop animation) |
| `components/WishlistButton.tsx` | Heart button |
| `components/CategoryTiles.tsx` | Category tiles incl. Coming Soon |
| `components/HomeSections.tsx` | Promo tiles, Farm to home, QR promo, Customer benefits |
| `components/LocationPicker.tsx` + `context/LocationContext.tsx` | "Deliver to" PIN code |
| `context/ToastContext.tsx` | Toast messages – `useToast().show("Saved")` |
| `context/WishlistContext.tsx` | Wishlist (this browser only for now) |
| `components/Sheet.tsx` | Pop-up panel (bottom sheet on phones) |
| `components/InfoPage.tsx` | Layout for About, FAQ and policy pages |
| `app/template.tsx` | Fade-in when moving between pages |

Animations only move opacity/transform (cheap on phones) and switch off for people who turn on
"reduce motion" on their device.

## What is real and what is a placeholder

| Feature | Status |
| --- | --- |
| Products, prices, stock, farmers | From the database. `npm run db:setup` adds none; `npm run db:setup:demo` adds **sample data**, tagged "Sample", with the yellow bar |
| Cart, checkout, orders, tracking, cancel, wallet, addresses, login | Working (see BACKEND.md) |
| Online payments | Razorpay **TEST MODE** until real keys are added. No real money moves |
| Wishlist | Working, saved in this browser only. Later: save to the account |
| Delivery location (PIN) | Saved in this browser; pre-fills checkout; checked against the admin's delivery PIN codes (`/api/delivery/check`) |
| Coupons | Working – only codes the admin created (none yet) |
| Pre-orders | Live: book with a 20% advance (wallet / online), rest in cash on delivery; harvest ready → order; harvest failed or cancelled → full advance to the wallet |
| QR traceability | Scanner and result page work with real batch records (added through the admin API). Printing QR images is still to do |
| Policies, About story | Drafts with "[… to be provided by Nadendla Farms]" where only the client can answer |

## Before launch

1. Run `npm run db:setup` (no sample data) on the live database, then add the client's real products.
2. Fill in contact details, `about.story` and `legal` in `src/lib/site.ts`.
3. Have the Privacy, Terms and Refund pages reviewed by the client and a legal adviser.
4. Enter delivery PIN codes and slots (admin API), confirm coupon rules and pre-order rules.

## Checking your work

```
npm run build   # type-checks every page and builds the site
npm test        # unit tests (rules, validation, payments)
npm run dev     # then open http://localhost:3000
```
