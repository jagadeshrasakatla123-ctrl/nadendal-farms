# Admin dashboard (Phase 6 – 27 Nov 2026)

Open **/admin** after signing in as the owner (demo: 9000000001 / admin123) or as a team member.
Everything on the dashboard comes from the real database. Sections with no records yet say so
("No orders yet", "No products match") – nothing is invented.

## 1. Who can use it

| Account | What they see |
|---|---|
| **Owner** (role ADMIN) | Every section, including Staff, Settings and the Activity log. |
| **Team member** (role STAFF) | Only the sections the owner ticked for them. Everything else is hidden *and* refused by the server. |
| Customers, farmers, delivery partners | Sent away from /admin. The admin API answers 401 / 403. |

The owner adds team members in **Staff**: name, mobile number and the sections they may use.
The new team member gets a **one-time link** to choose their own password – the owner never sees or types it.
The owner can change a member's sections at any time (takes effect on their next click), make a new password link,
or **turn their login off** (this also signs them out everywhere).

### Sections a team member can be given

| Permission | Sections it opens |
|---|---|
| Orders | Orders – view, move between statuses, cancel, assign a delivery partner |
| Products & categories | Products (add, edit, switch on/off, archive, restore) and Categories |
| Inventory | Stock counts and stock history |
| Customers, farmers & delivery partners | Customers & partners list, approve farmers / partners |
| Payments & refunds | Payments list, refunds, "check stuck payments", resend messages |
| Delivery | Delivery partners, dispatch, PIN codes and slots |
| Offers & coupons | Coupons |
| Reports & analytics | Reports, analytics and CSV downloads (Phase 10) |
| Support requests, contact messages & customer feedback | Support (was "Messages" – Phase 10) |
| System health & error log | System health (Phase 10) |

**Only the owner** can: manage Staff, change Settings, read the Activity log, block accounts,
make password-reset links for customers / farmers / partners, and delete a customer's personal data on request.

Phase 10 sections (System health, Support, analytics, CSV downloads, account deletion) are explained in
[OPERATIONS.md](OPERATIONS.md).

A team member without *Payments & refunds* cannot refund, change a refund, or see the payment card on an order –
the buttons are hidden and the server refuses the action if it is sent anyway.

## 2. The modules

1. **Overview** – today's and last-7-days orders and sales, low stock, customers, approved farmers, products on sale;
   a "Needs attention" list (orders waiting for the farmer, unassigned ready orders, failed refunds, out-of-stock products,
   accounts waiting for approval, support requests waiting for a reply); latest orders and recent admin activity. Each tile only appears
   for people with the matching permission.
2. **Products** – search by name, filter by category, farmer and status (on sale / off / archived), 25 per page.
   *Add a product* for a farmer (same checks as the farmer's own form). *Archive* hides a product from the shop
   without deleting it (old orders keep working); *Restore* brings it back switched off so it can be checked first.
3. **Categories** – unchanged from Phase 4.
4. **Orders** – filter, search, 25 per page; move, cancel, refund (refund needs Payments).
5. **Customers & partners** – search, filter by role, 25 per page, approvals.
6. **Inventory** – search, low / all filter, 30 per page, set stock (recorded in stock history).
7. **Payments** – online payment history with a status filter (paid, failed, refunded…), 25 per page; refunds.
8. **Delivery** – each delivery partner with assigned / out for delivery / delivered today counts; orders ready for
   dispatch with no partner (assign from here); PIN codes and slots.
9. **Offers & coupons** – create, pause and edit coupons.
10. **Reports** – sales, top products and farmers from real orders (unchanged from Phase 4).
11. **Staff** (owner) – see section 1.
12. **Settings** (owner) – **Pause new orders** with a message (for holidays). While paused, people can still browse,
    but checkout refuses with your message. Also a read-only view of how the shop is set up (Razorpay, email, SMS:
    "set up" / "not set up" – secret keys are never shown).
13. **Activity log** (owner) – who did what and when, searchable, 50 per page.

## 3. Activity log

Every important change is written to the `AdminLog` table: product add / edit / archive / restore, stock changes,
order moves and cancellations, refunds, approvals, blocking, password links, coupon / delivery changes, staff changes,
settings, and every write through the admin API. Each line has the person's name, the action, what it was done to and
the time. Passwords, reset links and card details are never written to it.

## 4. Database changes (all additive – no data lost)

- `User.permissions` – the team member's sections (comma list; empty for everyone else). New role value `STAFF`.
- `AdminLog` – the activity log.
- `Setting` – small store settings (`orders.paused`, `orders.pausedMessage`).

On an existing database run **`npm run db:push`** once. No other commands are needed.

## 5. Where the code is

- `src/lib/staffRules.ts` – the permission rules (unit tested in `tests/unit/staffRules.test.ts`).
- `src/lib/staff.ts` – checks the signed-in person, writes the activity log.
- `src/lib/settings.ts` – reads store settings ("orders paused?").
- `src/lib/actions/adminTeam.ts` – add / archive / restore products, staff, settings.
- `src/app/admin/page.tsx`, `sections.tsx`, `team.tsx`, `AdminTools.tsx` – the dashboard screens.
- `src/lib/adminApi.ts` – every `/api/admin/...` call checks the permission for that section and logs writes.
