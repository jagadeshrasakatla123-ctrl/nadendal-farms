# Running the shop day to day – Phase 10, batch 1 (Nov 2026)

This guide is for the owner and the team. It explains the new admin sections and what to do when something
needs attention. All numbers on these pages come from real records in the database – nothing is estimated.

**After updating, run `npm run db:push` once.** It adds the new tables (ErrorLog, EnquiryNote, Feedback) and new
columns (on Enquiry and User). Existing data is kept.

---

## 1. Admin → System health

Needs the new permission **"System health & error log"** (the owner always has it). It shows:

| Line | What it means | What to do |
|---|---|---|
| Website server | How long the server has been running, Node.js version, memory | A very short time means it restarted – check the error log |
| Database | Can the server reach the database, and how many milliseconds it took | "Not reachable" = the site can't work. Over 500 ms = busy or slow server |
| Database size | The size of the database file (SQLite) or database (PostgreSQL), and row counts | Watch it grow over months; plan storage before it fills up |
| Database connections | PostgreSQL only: open connections out of the maximum | Close to the maximum = too many visitors or a connection leak |
| Online payments | Razorpay mode (off / test / live), webhook set up, last webhook received | A problem message here means payments may not work |
| Failed payments (24 h) | Customer payments that did not go through | A sudden jump can mean a Razorpay problem |
| Unfinished payments | Payments started more than 10 minutes ago, not finished | Press **Check stuck payments** in Orders |
| Refunds Razorpay could not complete | Refunds that failed | Retry or move to the wallet in Payments |
| Email / SMS that failed | Messages that could not be sent in the last 7 days | Check the Resend / MSG91 account and keys |

### Error log
- Every unexpected **server** error (pages, API, buttons and forms) is saved automatically by `src/instrumentation.ts`.
- Errors in a customer's **browser** are sent by the error page to `POST /api/errors` (max 10 per 10 minutes per network).
- Razorpay failures, webhook problems and email / SMS sending problems are saved too.
- **Never saved:** phone numbers, email addresses, keys, tokens, passwords, card numbers, database addresses and
  the part of a web address after `?`. They are replaced by `[phone]`, `[email]`, `[hidden]` before saving
  (`src/lib/supportRules.ts → redactSecrets`, unit tested).
- The same error from the same place is saved at most once a minute, so one problem can't fill the database.
- Entries older than **90 days are deleted automatically** each time the scheduled payment check runs
  (`POST /api/payments/reconcile` with the `CRON_SECRET` – see `.env.example`). Until that schedule is set up, press
  **Delete entries older than 30 days** now and then.

### Uptime monitoring (do this once the site is online – not done yet)
The System health page can only measure the server it runs on. To be told when the **whole website is down**,
use a free outside monitor:

1. Create a free account at UptimeRobot (uptimerobot.com) or Better Stack (betterstack.com).
2. Add an **HTTP(s) monitor** for `https://YOUR-DOMAIN/api/health`, checked every 5 minutes.
3. Alert when the answer is **not 200**. (`/api/health` answers 503 when the database can't be reached.)
4. Add your phone / email for alerts.

`/api/health` returns only: up / degraded, database ok, response time, uptime, payment mode. No keys, no personal data.

---

## 2. Admin → Support (was "Messages")

Needs the **"Support requests, contact messages & customer feedback"** permission.

One inbox for:
- messages from the public **Contact** page (people without an account – reply by phone or email), and
- requests customers open on **My profile → My support requests** (or "Need help with this order?" on an order).

**Topics:** question about an order, complaint, refund request, delivery, farmer, bulk order, other.
A **refund request** must be about one of the customer's own orders.

**Statuses:**
| Status | Meaning |
|---|---|
| New | Nobody has looked yet |
| In progress | The team is working on it (old "Read" messages show as this) |
| Waiting for customer | The team replied and is waiting for the customer |
| Resolved | Done. If the customer writes again it opens again |

**Replying:** write in the reply box, choose the next status, press **Send reply**. The customer sees the reply on the
website and gets a notification (website only – no SMS / email for replies yet).

**Refund requests – the safe way:**
1. Open the request. The order, what was paid and what was already refunded are shown.
2. Press **Open in Orders to refund →** and use the normal **Refund** button there (wallet or back to the payment).
3. Reply to the customer and mark the request **Resolved**.
A support request **never moves money by itself.**

### Customer feedback
After an order is **delivered**, the customer can give **1 to 5 stars** and a comment on the order page (for 30 days;
they can change it). See **Support → Customer feedback**: the average, how many of each star, and every comment.
Ratings are **only for the team** – they are never shown on the website, so there are no invented reviews.

---

## 3. Deleting a customer's personal data (privacy)

**The customer can do it themselves:** My profile → **Delete my account** → password + type `DELETE`.
**The owner can do it** when a customer asks by phone or email: Admin → Customers & partners → **Delete data…** →
type `DELETE` → Remove. (Owner only – the "accounts" right.)

| Removed | Kept (without personal details) |
|---|---|
| Name, phone number, email, password | Orders, order items, payments, refunds, wallet history |
| Saved addresses, cart, back-in-stock alerts | The star rating (the comment is removed) |
| Notifications, password-reset links, logged-in devices | |
| Support requests and their conversations | |
| Name / phone / address copied onto past orders | |

The account shows as **"Deleted customer"**, can never log in again, and can't be unblocked. The same phone number
can register again as a brand-new account. The activity log records *that* it happened, not the person's details.

**It is refused** (with the reason shown) while:
- an order is still in progress (not delivered or cancelled),
- a refund is not finished,
- an online payment was started in the last hour,
- the wallet has money (use it, or refund it first – otherwise the customer would lose it),
- a pre-order has an advance paid.

Farmers, delivery partners and team members can't be deleted this way – handle those by hand.

---

## 4. Admin → Reports: analytics and downloads

New at the bottom of Reports (needs the "Reports & analytics" permission):

- **All orders so far** – total orders, total sales (cancelled orders left out), pending (not yet delivered or cancelled),
  completed (delivered), cancelled / refunded. Each box opens the matching orders.
- **Revenue trend** – sales and orders per week (last 12 weeks, weeks start on Monday) or per month (last 12 months).
  India time.
- **Customer growth** – new customer accounts per week / month and the running total (deleted accounts not counted).
- **Stock levels now** – products in stock / low / out of stock (each product's own alert level), and the lowest ones.
- The existing parts stay as they were: sales by day, top products (best sellers), by category, by farm and payment
  method, and what customers searched for.

**CSV downloads** (open in Excel or Google Sheets):
| File | Contains |
|---|---|
| Daily orders (choose a date) | Every order placed that day: number, status, payment, farm, customer name, PIN code, items, all amounts, delivery slot and partner |
| Inventory | Every product (not archived): category, farm, unit, price, MRP, stock, alert level, status |
| Sales by day | Orders and sales for each day of the chosen period, with totals |

For privacy, the order file has **no phone numbers and no street addresses** – those stay in the admin panel.
Every download is written to the **Activity log**. Cells are protected so a spreadsheet can never run them as formulas.

---

## 5. Where the code is

| What | File |
|---|---|
| Rules (unit tested): support statuses, feedback, deletion checks, error cleaning | `src/lib/supportRules.ts`, `tests/unit/support.test.ts` |
| Analytics calculations (unit tested) | `src/lib/reports.ts`, `tests/unit/reports.test.ts` |
| Error log | `src/instrumentation.ts`, `src/lib/errorLog.ts`, `src/app/api/errors/route.ts` |
| Health measurements | `src/lib/health.ts`, `src/app/api/health/route.ts`, `src/app/admin/health.tsx` |
| Support | `src/lib/support.ts`, `src/lib/actions/support.ts`, `src/app/admin/support.tsx`, `src/app/account/support/` |
| Feedback | `src/lib/actions/feedback.ts`, `src/app/orders/FeedbackForm.tsx` |
| Account deletion | `src/lib/accountDeletion.ts`, `deleteMyAccount` in `src/lib/actions/account.ts`, `deleteCustomerAccount` in `src/lib/actions/admin.ts` |
| Analytics page and CSV | `src/app/admin/analytics.tsx`, `src/app/api/admin/reports/[kind]/route.ts` |

## 6. Not done yet (later Phase 10 batches)
- PostgreSQL switch, automatic backups, restore test, pgAdmin guide (batch 2).
- SEO: sitemap, robots.txt, structured data, sharing previews.
- Deployment, HTTPS, outside uptime monitor, dependency security check (`npm audit` – needs internet, run it on your PC).
- Email / SMS for support replies (only the website notification now).
