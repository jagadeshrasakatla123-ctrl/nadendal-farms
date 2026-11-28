import "server-only";
import { randomBytes } from "node:crypto";
import { db } from "./db";
import { hashPassword } from "./auth";
import { logAdmin } from "./staff";
import { CLOSED_STATUSES } from "./rules";
import { DELETED_NAME, deletedPhone, deletionBlockers, type DeletionFacts } from "./supportRules";

// DELETE A CUSTOMER'S PERSONAL DATA (Phase 10 – privacy). Used by "Delete my account" (the customer) and by the
// owner in Admin → Customers when a customer asks by phone or email.
//
// What is REMOVED: name, phone, email, password, saved addresses, cart, back-in-stock alerts, notifications,
//   password-reset links, logged-in devices, support conversations, and the name / phone / address copied
//   onto their past orders. Feedback keeps only the star rating.
// What is KEPT (without personal details): the orders, payments, refunds and wallet history themselves – the business
//   must keep its sales and money records. They now belong to "Deleted customer".
// It is REFUSED while an order is open, a refund is unfinished, an online payment is in progress, or the wallet has
//   money – so nobody loses money or a delivery (supportRules.deletionBlockers).

export class DeletionError extends Error {
  constructor(public reasons: string[]) { super(reasons.join(" ")); }
}

export async function deletionFacts(userId: string): Promise<DeletionFacts | null> {
  const u = await db.user.findUnique({ where: { id: userId }, select: { role: true, deletedAt: true, walletBalance: true } });
  if (!u) return null;
  const orderIds = (await db.order.findMany({ where: { customerId: userId }, select: { id: true } })).map((o) => o.id);
  const [openOrders, unfinishedRefunds, paymentsInProgress, heldPreorders] = await Promise.all([
    db.order.count({ where: { customerId: userId, status: { notIn: CLOSED_STATUSES } } }),
    orderIds.length ? db.refund.count({ where: { status: { in: ["PENDING", "FAILED"] }, orderId: { in: orderIds } } }) : 0,
    db.payment.count({ where: { userId, status: "CREATED", createdAt: { gte: new Date(Date.now() - 3_600_000) } } }),
    db.preorderRecord.count({ where: { userId, OR: [{ status: "ADVANCE_PAID" }, { status: "ADVANCE_PENDING", createdAt: { gte: new Date(Date.now() - 3_600_000) } }] } }),
  ]);
  return { role: u.role, deleted: !!u.deletedAt, walletBalance: u.walletBalance, openOrders, unfinishedRefunds, paymentsInProgress, heldPreorders };
}

/** Removes the personal data. `by` = who did it (the customer themself, or the owner). Throws DeletionError with the reasons if not allowed. */
export async function deleteCustomerData(userId: string, by: { id: string; name: string; isOwner: boolean }) {
  const facts = await deletionFacts(userId);
  if (!facts) throw new DeletionError(["Account not found."]);
  const blockers = deletionBlockers(facts);
  if (blockers.length) throw new DeletionError(blockers);

  await db.$transaction(async (tx) => {
    // Check again inside the transaction: nothing may have started in between.
    const u = await tx.user.findUnique({ where: { id: userId }, select: { walletBalance: true, deletedAt: true } });
    const open = await tx.order.count({ where: { customerId: userId, status: { notIn: CLOSED_STATUSES } } });
    if (!u || u.deletedAt || u.walletBalance > 0 || open > 0) throw new DeletionError(["Something changed just now – please try again."]);

    await tx.session.deleteMany({ where: { userId } });
    await tx.address.deleteMany({ where: { userId } });
    await tx.cartItem.deleteMany({ where: { userId } });
    await tx.stockAlert.deleteMany({ where: { userId } });
    await tx.passwordReset.deleteMany({ where: { userId } });
    await tx.notification.deleteMany({ where: { userId } }); // their email / SMS delivery rows go with them
    const requests = await tx.enquiry.findMany({ where: { userId }, select: { id: true } });
    if (requests.length) {
      await tx.enquiryNote.deleteMany({ where: { enquiryId: { in: requests.map((r) => r.id) } } });
      await tx.enquiry.deleteMany({ where: { userId } });
    }
    await tx.feedback.updateMany({ where: { customerId: userId }, data: { comment: "" } });
    await tx.preorderRecord.updateMany({
      where: { userId },
      data: { customerName: DELETED_NAME, phone: "", address: "Removed at the customer's request", addressJson: "{}", instructions: "" },
    });
    await tx.order.updateMany({
      where: { customerId: userId },
      data: { customerName: DELETED_NAME, phone: "", address: "Removed at the customer's request", addressJson: "{}", instructions: "" },
    });
    await tx.user.update({
      where: { id: userId },
      data: {
        name: DELETED_NAME, phone: deletedPhone(userId), email: null,
        passwordHash: hashPassword(randomBytes(24).toString("hex")), // nobody knows it: the account can never log in again
        blocked: true, deletedAt: new Date(),
      },
    });
    await logAdmin(tx, by.isOwner ? { id: by.id, name: by.name } : null, "account.delete", userId, by.isOwner ? "personal data removed by the owner on request" : "personal data removed by the customer");
  });
}
