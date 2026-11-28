# Backend, payments, notifications and admin (Phase 4)

Builds on the existing Next.js + Prisma backend (see BACKEND.md, CATALOGUE.md, CHECKOUT.md). Nothing was rebuilt;
this phase added password reset, Razorpay refunds and webhook safety, notifications and the admin dashboard screens.

## 1. How the backend is organised
| Layer | Where | What it does |
|---|---|---|
| Routes ("controllers") | `src/app/api/**/route.ts` and server actions in `src/lib/actions/*.ts` | Read the request, check login / role / origin, call a service, answer |
| Services | `src/lib/*.ts` – `orders.ts`, `checkout.ts`, `refunds.ts`, `notify.ts`, `passwordReset.ts`, `catalogAdmin.ts`, `inventory.ts` | The business rules and database work |
| Providers | `payments.ts` (Razorpay), `messaging.ts` (Resend email, MSG91 SMS) | The only files that talk to outside companies |
| Rules | `rules.ts`, `checkoutRules.ts`, `productRules.ts`, `validate.ts` | Numbers, statuses and input checks, shared by browser and server |
| Database | `prisma/schema.prisma`, `src/lib/db.ts` | SQLite now, PostgreSQL for the live site |

## 2. Accounts
- Sign up, log in, log out: website forms and `POST /api/auth/register`, `/api/auth/login`, `/api/auth/logout`.
- Passwords are scrambled with scrypt and a random salt; sessions are random tokens in an HttpOnly cookie (only a
  fingerprint is stored). Roles: CUSTOMER, FARMER, DELIVERY, ADMIN – nobody can sign up as ADMIN.
- **Password reset** (`/forgot-password` → link → `/reset-password`, or `POST /api/auth/password-reset` and
  `/api/auth/password-reset/confirm`):
  - a one-time link (random 32-byte token, only its fingerprint stored) that works for 30 minutes;
  - sent by SMS (MSG91 template `PASSWORD_RESET`) and/or email (Resend, if the person saved an email);
  - the same answer whether or not the number has an account; 3 requests per number per hour;
  - using it logs out every device and cancels the other links;
  - **until SMS or email is set up** the page says so, and the admin can make a link for a person
    (People tab → *Reset link*) after checking who they are.

## 3. Razorpay
| Step | How |
|---|---|
| Payment order | Created on the server for the server's amount (`createGatewayOrder`). Only the public key id goes to the browser. |
| Methods | Whatever the Razorpay account has switched on – UPI, cards, net-banking, wallets, EMI. Nothing to change in the code. |
| Verification | `HMAC_SHA256(order_id + "|" + payment_id, key_secret)` checked on the server. The order is created only after this. |
| Webhook | `/api/payments/razorpay/webhook` checks `X-Razorpay-Signature`; events `payment.captured`, `order.paid`, `payment.failed`, `refund.processed`, `refund.failed`. |
| Duplicate events | Each `X-Razorpay-Event-Id` is saved once (`WebhookEvent`); a repeat is acknowledged and ignored. Turning a payment into an order and counting a refund are also each done once. |
| Failed payment | Marked FAILED with Razorpay's reason; the checkout attempt is released so the customer can try again. No order. |
| Stuck payment | Admin → Payments → *Check stuck payments* (or the cron) asks Razorpay and creates the order if it was paid. |
| Amount check | A webhook whose amount differs from ours is ignored and logged. |
| Paying again after a lost connection | Before the payment window opens a second time for the same checkout, the server asks Razorpay whether the first payment already went through. If yes, the order is shown instead (Phase 7). |
| Late payments | A payment Razorpay captures after our 24-hour "expired" mark still becomes an order, or a wallet refund if the order can no longer be made (Phase 7). |

**Refunds** (`src/lib/refunds.ts`, table `Refund`):
- Where money for a cancelled online order goes is a setting: `ONLINE_REFUND_TO` = `WALLET` (instant, default, matches
  the current refund-policy page) or `SOURCE` (back to the UPI / card / bank through Razorpay).
- A source refund is saved as PENDING, sent to Razorpay, and only **counted when Razorpay confirms it** (straight
  away or by the `refund.processed` webhook). The order shows "Refund processing", then "Refunded".
- A refund can never be more than what was paid and not refunded yet (pending refunds count too).
- If Razorpay refuses, the refund is FAILED and nothing is counted; the admin can **Retry** or send it **To wallet**.
- Admin → Orders → *Refund*: full or part refund (e.g. damaged produce) to the wallet or to the original method.
  Payment status becomes *Partly refunded* or *Refunded*.

**Must be set in the Razorpay Dashboard (checked in Phase 7):** Account & Settings → Payment capture →
**Automatic capture ON**. The website treats a payment with a valid Razorpay signature as paid; with manual capture,
Razorpay would hold the money as "authorized" and give it back after a few days while the order goes ahead.

**Your PC's `.env` is still the Phase 1 version.** It has no `RAZORPAY_WEBHOOK_SECRET`, `ONLINE_REFUND_TO`, `APP_URL`,
`CRON_SECRET` or email / SMS lines, and an old comment about "DEMO payments" (there are no demo payments – with empty keys
online payment is simply switched off). Copy the missing lines from `.env.example` when you add the Razorpay test keys.

**Testing with Razorpay test keys (on your PC):**
1. Razorpay Dashboard → switch to **Test mode** → API keys → put `rzp_test_…` and the secret in `.env`.
2. Add the webhook (Test mode) pointing to your site – for a local PC you need a public tunnel address
   (e.g. ngrok); without it, payments still work through the browser and the *Check stuck payments* button.
3. Restart `npm run dev`, place an order with **Pay online**, and pay with Razorpay's test UPI / card details.
4. Cancel the order (with `ONLINE_REFUND_TO="SOURCE"`) and check the refund in the Razorpay test dashboard and in
   Admin → Payments.

## 4. Notifications
- Messages: order placed / payment confirmed, confirmed, (processing, packed, ready – website only), out for delivery,
  delivered, cancelled, refund, password changed; farmers get "new order", delivery partners "delivery assigned".
- Always shown on the website: **Notifications** in the account menu (`/notifications`, `GET/POST /api/notifications`).
- Also sent by **email** (Resend) and **SMS** (MSG91 – one DLT-approved template per message type) **only when the keys
  are in `.env`**. Each attempt is recorded in `NotificationDelivery`: SENT only when the provider accepted it;
  otherwise PENDING (retried up to 3 times), FAILED, NOT_CONFIGURED or NO_ADDRESS. Nothing is ever faked as sent.
- Notifications are saved in the same database transaction as the order change; sending happens a moment later,
  from Admin → Payments → *Send waiting messages*, and from the cron (`POST /api/payments/reconcile`).
- To use other companies (e.g. Twilio, WhatsApp Cloud API, SendGrid), replace `sendEmail` / `sendSms` in `messaging.ts`.

## 5. Admin dashboard (`/admin`) – updated in Phase 6, see [ADMIN.md](ADMIN.md) for staff, permissions and the new sections
| Tab | What you can do |
|---|---|
| Sales report | Orders, sales, delivered sales, average order, items sold, discounts, cancellations, refunds; by day, top products, category, farm, payment method (7 / 30 / 90 days, India time) |
| Orders | Filter by status, search by order ID / number / phone, move to the next allowed step, cancel, assign delivery partner, refund |
| Products | Edit any product (existing) |
| Categories | Rename, describe, reorder, switch On sale / Coming soon / Hidden, add a category |
| Inventory | Low / out-of-stock list, set a stock count with a reason (recorded in stock history), latest stock changes |
| People | Search customers, farmers, delivery partners; approve, verify, block; customer order totals; password-reset link |
| Payments | Razorpay mode and webhook status, stuck-payment check, online payments with method and refunds, refund retry / to wallet, email & SMS status and *Send waiting messages* |
| Delivery & coupons | Delivery PIN codes (fee, free-delivery amount, minimum, COD, estimate), delivery slots, coupons |
| Messages | Contact-form messages (existing) |

Every admin button is a server action that checks the ADMIN role again on the server; the admin API (`/api/admin/**`)
does the same and also refuses requests from other websites.

## 6. Security summary
Input checks on every form and API; role checks on the server; rate limits (login, sign-up, password reset, checkout,
coupons, PIN check, cart check, address changes); CSRF guard (same-origin check) on API writes; scrypt passwords;
HttpOnly session cookies; payment signature and webhook signature checks; amounts always from the database; secret
keys only on the server (`.env`, never sent to the browser); friendly error messages without internal details;
orders and notifications visible only to the people they belong to.

## 7. Database tables added in Phase 4
`Refund`, `WebhookEvent`, `PasswordReset`, `Notification`, `NotificationDelivery`; `Payment` gained `method` and
`amountRefunded`.
