# Cart & checkout (Phase 3)

How the cart, addresses, delivery, coupons, payment choice, order creation and order statuses work –
and what the client still has to set up. Written for non-programmers first, file names at the end of each part.

## 1. The cart
- Add, remove, + / −, or type a quantity. Quantities are whole numbers from 1 up to the stock left (max 99 per item,
  50 different items). Each product and pack size appears only once.
- Item totals and the cart total update straight away. **Delivery is free only on a customer's FIRST order of ₹299
  or more; every other order pays ₹29** (client's rule, Nov 2026 – `FREE_DELIVERY_FIRST_ORDER_ONLY` in `src/lib/rules.ts`).
  "First order" = no earlier orders or pre-order bookings (cancelled ones don't count). Signed-out shoppers see ₹29
  in the cart; the checkout decides. A delivery area can have its own fee and amount (see 3).
- **Kept after a refresh** and when moving between pages (browser storage).
- **Logged in:** the cart is also saved to the account (`CartItem` table), so it follows you to another phone.
  **After login** the guest cart is merged in – the bigger quantity of each item wins.
- **After logout** the account's cart is removed from that device (it stays saved on the account).
- If an item sells out, is switched off or becomes "Coming soon", it is removed from the cart **with a message**.
- The cart page asks the server for today's prices and stock before checkout.

Files: `src/context/CartContext.tsx`, `src/components/CartView.tsx`, `src/lib/cart.ts`, `src/lib/actions/cart.ts`, `GET/PUT /api/cart`.

## 2. Addresses
Fields: label (Home / Work / Other), receiver's name, mobile, house / flat, street, area, landmark (optional),
town / city, state, PIN code, delivery instructions (optional). Up to 10 per customer.

- **Checks (browser and again on the server):** Indian PIN code = 6 digits, not starting with 0. Mobile = 10 digits
  starting 6–9 (+91 or a leading 0 is removed). State must be one of the Indian states / union territories.
- Add, edit, delete, make default – on **Saved addresses** (`/account/addresses`) and inside the checkout.
- A customer can only see or use **their own** addresses.
- Every order keeps a **copy** of the address, so editing or deleting an address never changes old orders.

Files: `src/components/AddressBook.tsx`, `src/lib/actions/account.ts`, `checkAddressInput` in `src/lib/checkoutRules.ts`.

## 3. Delivery areas (PIN codes) – set by the admin
Table `ServiceArea`. For each PIN code: area name, city, state, on/off, delivery fee, free-delivery amount,
minimum order, cash on delivery yes/no, and an **estimate** text (e.g. "Next day").

- **While no PIN codes are entered** (the starting state) the shop does not know where it delivers, so it promises
  nothing: orders are taken as **Pending confirmation**, the customer is told the team will confirm delivery to their
  PIN code, and no delivery time is shown. To close checkout completely instead, set
  `ACCEPT_ORDERS_WITHOUT_SERVICE_AREAS = false` in `src/lib/rules.ts`.
- **Once any PIN code is entered**, every other PIN code is refused ("Sorry, we don't deliver to PIN code …").
- The **estimate** is shown only if the admin typed one, from real delivery experience. Nothing is invented.

Admin API:

    GET    /api/admin/service-areas
    POST   /api/admin/service-areas   { "pin": "522002", "area": "Brodipet", "city": "Guntur", "state": "Andhra Pradesh",
                                        "deliveryFee": 20, "freeDeliveryAbove": 399, "minOrderValue": 100,
                                        "codAvailable": true, "estimate": "Next day" }
    PATCH  /api/admin/service-areas/522002   (any of the fields)
    DELETE /api/admin/service-areas/522002
    GET    /api/delivery/check?pin=522002    (public – used by the "Deliver to" box and the checkout)

## 4. Delivery options and slots
- **Standard delivery** – always offered (where the PIN code is served).
- **Scheduled delivery** – only when the admin has created slots (table `DeliverySlot`): label, start / end time
  (India time), days of the week, booking cut-off (minutes before the start), how many checkouts per day, extra fee.
  Customers see the next 3 days (`SLOT_BOOKING_DAYS`). Full or closed slots are shown greyed out.
- **Delivery instructions** are part of the address and travel with the order to the delivery partner.

Admin API:

    GET/POST /api/admin/delivery-slots   { "label": "Morning", "startTime": "07:00", "endTime": "10:00",
                                           "daysOfWeek": "1,2,3,4,5,6", "cutoffMinutes": 180, "capacity": 20, "fee": 0 }
    PATCH/DELETE /api/admin/delivery-slots/:id
    GET /api/delivery/slots   (public)

## 5. Order summary – always from the server
Items total · coupon discount · delivery charge · scheduled-slot charge · other charges · taxes · **Total payable**.

- The browser only sends **product ids, quantities and the ids of the choices** (address, slot, coupon code, payment
  method). Every price comes from the database; anything else in the request is ignored.
- The bill is worked out again **inside the database transaction** that saves the order, so a price change, a sold-out
  item, a full slot or a used-up coupon at that moment is caught.
- **Taxes:** none are added until the client's accountant confirms the rates (`TAX_RULES` in `src/lib/rules.ts`).
  Many fresh farm products are GST-exempt; some packed items may not be.
- **Other charges** (e.g. packing): none until configured (`EXTRA_CHARGES`).
- One checkout makes **one order per farm** (each farm harvests and packs its part). The delivery charge sits on the
  first order; a coupon discount is shared between them so a cancelled part refunds the right amount.

Files: `computeBill` in `src/lib/checkoutRules.ts`, `evaluateCheckout` in `src/lib/checkout.ts`.

## 6. Coupons – created by the admin only
Table `Coupon`: code, PERCENT or FLAT, value, maximum discount, minimum order value, start and expiry date,
total uses allowed, uses per customer (default 1), on/off. Each use is recorded in `CouponRedemption`; when a whole
checkout is cancelled the use is given back. **There are no coupons until the admin creates one.**
Wrong codes are counted – after 15 wrong tries in 10 minutes the customer has to wait.

    GET/POST /api/admin/coupons   { "code": "FRESH10", "discountType": "PERCENT", "value": 10, "maxDiscount": 50,
                                    "minOrderValue": 300, "expiresAt": "2026-12-31T23:59:00+05:30", "usageLimit": 100 }
    GET/PATCH /api/admin/coupons/:id     (switch off with { "active": false }; coupons are never deleted)

## 7. Payment methods
| Method | Now (Phase 3) | Later |
|---|---|---|
| **Cash on delivery** | Works. The customer pays the whole amount at the door (`COD_ADVANCE_PERCENT = 0`). Payment status *Pending* until delivered, then *Paid*. | Set `COD_ADVANCE_PERCENT = 20` once online payment is live to ask for a 20% advance again. |
| **Online (Razorpay)** | Shown as "not set up yet" – no Razorpay keys. Nothing can be paid or marked Paid. | Phase 5: keys, webhook, go-live checks. The code is already in `src/lib/payments.ts` (the only file that talks to the provider). |
| **Wallet** | Shown with the balance. Works only when the balance covers the total (balances are 0 without online top-ups; demo data has ₹500 sample money). | Phase 6: real wallet top-ups and rules. |

Payment statuses: **Pending, Processing, Paid, Failed, Refunded, Partly refunded.** An online order is created only
**after** the server has verified the payment with Razorpay's signature – the website never shows a payment as
successful on its own. Every online attempt is recorded in the `Payment` table (provider, amount, status).

For developers only: `PAYMENTS_TEST_WINDOW="yes"` in `.env` (without Razorpay keys) opens a clearly labelled test
window to try the online flow. No money moves, and it never works when `NODE_ENV=production`.

## 8. Pre-orders – book before harvest (live, Nov 2026) – rules in `src/lib/preorderRules.ts`, engine in `src/lib/preorders.ts`
- **Open a product:** the farmer or admin → product **Edit** → *Pre-order* part: switch on, expected harvest date,
  booking limit (units, optional), note. (Also possible through the admin API.)
- **Book (customer, product page):** how many (1–20) and which saved address → the server works out items + delivery
  (same free-delivery rule) → pay the **20% advance** from the **wallet** (taken in the same step as the booking) or
  **online** (booked only after Razorpay confirms; if the booking can't go ahead – e.g. the harvest got fully booked
  while paying – the whole amount goes to the wallet). Price and delivery charge are fixed at booking.
- **Booking limit:** paid bookings and online payments started in the last hour count against it.
- **My pre-orders** (`/preorders`): status, money, address; **cancel** any time before the harvest is ready → the
  **full advance back to the wallet**.
- **Farmer panel → Pre-orders / Admin → Pre-orders** ("orders" permission): per booking or for all bookings of a product:
  - **Harvest ready** → the booking becomes a normal order: `COD`, advance already paid, **the remaining 80% collected
    in cash on delivery**. The harvested quantity is added to stock and taken by the order in the same step (stock
    history: RESTOCK + ORDER), so it never competes with the shop's normal stock.
  - **Harvest failed** → the booking is cancelled and the **full advance goes back to the wallet**.
- After that the order follows the normal steps and cancellation rules (a refund of the advance goes to the wallet).
- Closing the payment window releases the booking at once; unpaid online bookings are closed after 24 hours by the
  scheduled payment check (`POST /api/payments/reconcile`).
- Not built: paying the 80% online at the door (the delivery partner collects cash), refunds of the advance back to UPI / card.

## 9. Wallet (prepared)
- Balance, history (with order ID and balance after each entry), refunds for cancelled orders, top-up form.
- **The ₹300 rule is a setting** (`WALLET_RULES` in `src/lib/rules.ts`): `minBalance: 300` and `appliesTo: []`.
  Empty means the rule is not checked anywhere – only the ₹300 minimum top-up applies. Add `"WALLET_PAYMENT"`, `"COD"`
  or `"PREORDER"` to require ₹300 in the wallet for that. The client must confirm which one they mean.
- Adding money needs online payment, so the top-up button is disabled until Phase 5/6.

## 10. Placing an order (what the server does)
1. Checks the customer is logged in (and not blocked) – rate-limited (20 attempts / 10 minutes).
2. Checks the **duplicate-order key** (see below).
3. Checks the address belongs to the customer and the PIN code is served.
4. Checks every product is on sale, available and **in stock**; re-reads prices.
5. Works out the delivery charge, slot charge, coupon, taxes and total.
6. Checks the payment method is available.
7. Creates the order ID (e.g. `NFMWYP60UR21CD`), saves the orders, items, address copy, payment method, payment
   status, order status and the first history line, takes the stock (with stock history) and records the coupon use –
   **all in one transaction**: if anything fails, nothing is saved.
8. Removes the bought items from the saved cart and opens the **order confirmation** page.

**Duplicate orders:** the checkout page makes a random key for each attempt. A double click, a refresh or a network
retry with the same key returns the first result instead of creating a second order (table `CheckoutRequest`).

## 11. Order statuses and history
`Pending confirmation → Confirmed → Processing (harvesting) → Packed → Ready for dispatch → Assigned for delivery →
Out for delivery → Delivered`, or `Cancelled → Refund processing → Refunded`.

| Step | Who may do it |
|---|---|
| Confirm, start processing, packed, ready for dispatch | the farmer of that order, or the admin |
| Assign / give back, out for delivery, delivered | the delivery partner (their own orders), or the admin |
| Refund processing → refunded | the admin |
| Cancel | customer and farmer before processing starts; admin until the delivery partner picks it up |

Every change writes a line to the order history (`OrderEvent`) with the time and who did it. The rules are in
`TRANSITIONS` in `src/lib/rules.ts` and are checked on the server for every change. Admin API:

    POST /api/admin/orders/:id/status   { "to": "CONFIRMED" }  |  { "to": "ASSIGNED", "deliveryPartnerId": "…" }
                                        |  { "to": "CANCELLED", "note": "reason" }

## 12. Order confirmation and receipt
`/order-confirmation?group=<order ID>` shows the order ID, date, customer, delivery address, products and
quantities, payment method and status, total, and delivery information only when it is real (a chosen slot or the
admin's estimate). Buttons: View order, Continue shopping, Download receipt (the browser's "Save as PDF").
It is a **receipt, not a tax invoice** – a GST invoice needs the client's legal name, GSTIN and tax rules.
Only the customer who placed the order can open it.

## 13. Database tables used
| Spec name | Table |
|---|---|
| carts / cart_items | `CartItem` (one row per customer + product; guests keep the cart in the browser) |
| customer_addresses | `Address` |
| delivery_slots | `DeliverySlot` (+ `ServiceArea` for PIN codes) |
| coupons | `Coupon` + `CouponRedemption` |
| orders / order_items | `Order` / `OrderItem` |
| order_status_history | `OrderEvent` |
| payment_records | `Payment` (online attempts) + `paymentStatus`, `amountPaid`, `amountRefunded` on `Order` |
| pre_order_records | `PreorderRecord` |
| wallet_records | `WalletTransaction` |
| (duplicate-order guard) | `CheckoutRequest` |

## 14. Tests
- `npm test` – unit tests of the bill, coupons, slots, addresses, statuses, wallet rule, pre-order split.
- `npm run test:api` – with `npm run dev` running; includes the delivery and admin checkout APIs.
