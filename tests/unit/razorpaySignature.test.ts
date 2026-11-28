// Unit tests for src/lib/razorpaySignature.ts – run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { checkoutSignatureValid, webhookSignatureValid } from "../../src/lib/razorpaySignature.ts";

const SECRET = "test_secret_for_unit_tests_only";
const sign = (data: string, secret = SECRET) => createHmac("sha256", secret).update(data).digest("hex");

test("checkout signature: genuine message accepted", () => {
  const sig = sign("order_ABC|pay_XYZ");
  assert.equal(checkoutSignatureValid("order_ABC", "pay_XYZ", sig, SECRET), true);
});

test("checkout signature: tampering rejected", () => {
  const sig = sign("order_ABC|pay_XYZ");
  assert.equal(checkoutSignatureValid("order_ABC", "pay_OTHER", sig, SECRET), false, "different payment id");
  assert.equal(checkoutSignatureValid("order_OTHER", "pay_XYZ", sig, SECRET), false, "different order id");
  assert.equal(checkoutSignatureValid("order_ABC", "pay_XYZ", sign("order_ABC|pay_XYZ", "wrong"), SECRET), false, "signed with another key");
  assert.equal(checkoutSignatureValid("order_ABC", "pay_XYZ", "demo", SECRET), false, "fake value");
  assert.equal(checkoutSignatureValid("order_ABC", "pay_XYZ", sig, ""), false, "no secret configured");
});

test("webhook signature: uses the exact raw body", () => {
  const body = JSON.stringify({ event: "payment.captured", payload: { payment: { entity: { id: "pay_1", order_id: "order_1", amount: 3200 } } } });
  assert.equal(webhookSignatureValid(body, sign(body), SECRET), true);
  assert.equal(webhookSignatureValid(body + " ", sign(body), SECRET), false, "one extra space breaks it");
  assert.equal(webhookSignatureValid(body, null, SECRET), false, "missing header");
  assert.equal(webhookSignatureValid(body, sign(body), ""), false, "webhook secret not set");
});
