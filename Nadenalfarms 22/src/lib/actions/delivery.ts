"use server";
import { revalidatePath } from "next/cache";
import { assertRole } from "@/lib/auth";
import { moveOrder } from "@/lib/orders";

// DELIVERY PARTNER ACTIONS – every step is checked against TRANSITIONS in src/lib/rules.ts.
//   Ready for dispatch → (Accept) Assigned → (Picked up) Out for delivery → (Delivered) Delivered

const id = (form: FormData) => String(form.get("id") ?? "");
const partner = async () => {
  const user = await assertRole(["DELIVERY"]);
  if (!user.approved) throw new Error("Your account is waiting for admin approval.");
  return user;
};

/** Take an order that is ready for dispatch. Only one partner can get it. */
export async function acceptDelivery(form: FormData) {
  const user = await partner();
  await moveOrder(id(form), "ASSIGNED", { id: user.id, role: "DELIVERY" }, { scope: { deliveryBoyId: null }, note: `Accepted by ${user.name}` });
  revalidatePath("/", "layout");
}

/** Give an accepted order back (before pickup), so another partner can take it. */
export async function releaseDelivery(form: FormData) {
  const user = await partner();
  await moveOrder(id(form), "READY_FOR_DISPATCH", { id: user.id, role: "DELIVERY" }, { scope: { deliveryBoyId: user.id }, note: `Released by ${user.name}` });
  revalidatePath("/", "layout");
}

/** Collected from the farmer. After this the customer cannot cancel. */
export async function pickUpOrder(form: FormData) {
  const user = await partner();
  await moveOrder(id(form), "OUT_FOR_DELIVERY", { id: user.id, role: "DELIVERY" }, { scope: { deliveryBoyId: user.id }, note: `Picked up by ${user.name}` });
  revalidatePath("/", "layout");
}

/** Mark delivered. For COD, this confirms the remaining cash was collected (payment status becomes Paid). */
export async function markDelivered(form: FormData) {
  const user = await partner();
  await moveOrder(id(form), "DELIVERED", { id: user.id, role: "DELIVERY" }, { scope: { deliveryBoyId: user.id } });
  revalidatePath("/", "layout");
}
