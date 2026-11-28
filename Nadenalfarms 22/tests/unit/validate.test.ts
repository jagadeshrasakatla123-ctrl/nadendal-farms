// Unit tests for src/lib/validate.ts – run with: npm test   (needs Node.js 22.6 or newer)
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  cleanCartLines, cleanPhone, detectImageType, int, isEmail, isMobile, isPin,
  longText, passwordProblem, safeNext, text, MAX_CART_LINES,
} from "../../src/lib/validate.ts";

test("phone numbers", () => {
  assert.equal(cleanPhone("+91 98765 43210"), "9876543210");
  assert.equal(isMobile("9876543210"), true);
  assert.equal(isMobile("+91-98765-43210"), true);
  assert.equal(isMobile("5876543210"), false, "must start with 6-9");
  assert.equal(isMobile("98765"), false);
  assert.equal(isMobile(undefined), false);
});

test("PIN codes and emails", () => {
  assert.equal(isPin("522001"), true);
  assert.equal(isPin("022001"), false, "Indian PINs never start with 0");
  assert.equal(isPin("52200"), false);
  assert.equal(isEmail("a@b.in"), true);
  assert.equal(isEmail("not-an-email"), false);
  assert.equal(isEmail("a@b"), false);
});

test("text and numbers", () => {
  assert.equal(text("  Ramesh   Reddy ", 2, 60), "Ramesh Reddy");
  assert.equal(text("x", 2, 60), null);
  assert.equal(text({}, 1, 10), null);
  assert.equal(longText("line 1\r\nline 2", 5, 50), "line 1\nline 2");
  assert.equal(int("12", 0, 100), 12);
  assert.equal(int(1.5, 0, 100), null);
  assert.equal(int("abc", 0, 100), null);
  assert.equal(int("", 0, 100), null);
  assert.equal(int(101, 0, 100), null);
});

test("passwords", () => {
  assert.equal(passwordProblem("customer123"), null);
  assert.match(passwordProblem("short1") ?? "", /at least 8/);
  assert.match(passwordProblem("12345678") ?? "", /letters/);
  assert.match(passwordProblem(undefined) ?? "", /at least/);
});

test("safe redirects block other websites", () => {
  assert.equal(safeNext("/checkout"), "/checkout");
  assert.equal(safeNext("//evil.com"), "/");
  assert.equal(safeNext("https://evil.com"), "/");
  assert.equal(safeNext("/\\evil.com"), "/");
  assert.equal(safeNext(null), "/");
});

test("cart lines from the browser are cleaned", () => {
  const id = "cm1abcdefghijklmnopqrstuv";
  assert.deepEqual(cleanCartLines({ [id]: 2 }), { [id]: 2 });
  assert.deepEqual(cleanCartLines({ [id]: 0 }), {}, "zero dropped");
  assert.deepEqual(cleanCartLines({ [id]: 1.5 }), {}, "fractions dropped");
  assert.deepEqual(cleanCartLines({ [id]: 500 }), {}, "over 99 dropped");
  assert.deepEqual(cleanCartLines({ "../../etc": 1 }), {}, "odd ids dropped");
  assert.deepEqual(cleanCartLines(["a"]), {});
  assert.deepEqual(cleanCartLines(null), {});
  const many = Object.fromEntries(Array.from({ length: 80 }, (_, i) => [`cm${String(i).padStart(20, "0")}`, 1]));
  assert.equal(Object.keys(cleanCartLines(many)).length, MAX_CART_LINES);
});

test("image type comes from the file's bytes, not its name", () => {
  assert.equal(detectImageType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0])), "jpg");
  assert.equal(detectImageType(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), "png");
  assert.equal(detectImageType(new Uint8Array([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50])), "webp");
  assert.equal(detectImageType(new TextEncoder().encode("<svg onload=alert(1)>")), null, "SVG/HTML refused");
  assert.equal(detectImageType(new Uint8Array([])), null);
});
