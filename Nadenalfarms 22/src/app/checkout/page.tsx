import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import CheckoutForm from "./CheckoutForm";

export const metadata: Metadata = { title: "Checkout" };

// CHECKOUT – only for logged-in people (others are sent to the login page and come back here).
// The guest cart is kept in the browser and merged into the account after login, so nothing is lost.
export default async function CheckoutPage() {
  const user = await requireUser(undefined, "/checkout");
  const addresses = await db.address.findMany({
    where: { userId: user.id },
    orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
    select: { id: true, label: true, name: true, phone: true, house: true, street: true, area: true, landmark: true, city: true, state: true, pin: true, instructions: true, isDefault: true },
  });
  return <CheckoutForm addresses={addresses} userName={user.name} userPhone={user.phone} />;
}
