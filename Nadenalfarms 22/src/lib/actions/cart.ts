"use server";
import { getUser } from "@/lib/auth";
import { checkCart, readCart, writeCart, type CartCheck, type Lines } from "@/lib/cart";
import { allow, clientIp, MINUTES } from "@/lib/ratelimit";

// CART SYNC for logged-in people. Returns null when nobody is logged in
// (the cart then simply stays in the browser, as before).

export async function loadCart(): Promise<Lines | null> {
  const user = await getUser();
  return user ? readCart(user.id) : null;
}

export async function saveCart(lines: Lines): Promise<Lines | null> {
  const user = await getUser();
  return user ? writeCart(user.id, lines) : null;
}

/** "Is everything in my cart still available at this price?" – used by the cart page before checkout. */
export async function validateCart(lines: Lines): Promise<CartCheck | null> {
  const user = await getUser();
  const who = user ? `user:${user.id}` : `ip:${await clientIp()}`;
  if (!(await allow(`cartcheck:${who}`, 120, MINUTES(10)))) return null;
  return checkCart(lines, user?.id ?? null);
}
