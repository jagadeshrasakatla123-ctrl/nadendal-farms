// DATABASE SETUP – run with:
//   npm run db:setup         → categories + test logins. NO products (the shop starts empty and honest).
//   npm run db:setup:demo    → the same, plus SAMPLE farmers, products, pack sizes and one sample batch
//                              for testing. Sample products show a "Sample" tag and the yellow demo bar.
// Running it again WIPES the database and starts fresh.
//
// Sample photos: free-to-use pictures from Pexels (pexels.com/license).

import { PrismaClient } from "@prisma/client";
import { randomBytes, scryptSync } from "node:crypto";
import { DEFAULT_CATEGORY_LIST } from "../src/lib/defaultCategories.mjs";

// SAFETY: this script ERASES the database. It refuses to run on the live site unless you
// really mean it (ALLOW_SEED=yes), so real orders and customers can never be wiped by mistake.
if (process.env.NODE_ENV === "production" && process.env.ALLOW_SEED !== "yes") {
  console.error("Refusing to seed: NODE_ENV is production. This would delete all real data.");
  process.exit(1);
}

const DEMO = process.argv.includes("--demo");
const db = new PrismaClient();

// Admin login. Set ADMIN_PHONE / ADMIN_PASSWORD in .env to choose your own;
// otherwise the public demo password below is used (development only!).
const ADMIN_PHONE = process.env.ADMIN_PHONE || "9000000001";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "admin123";

// Same method as src/lib/auth.ts
function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${scryptSync(password, salt, 64).toString("hex")}`;
}
// Same rule as slugify() in src/lib/productRules.ts
const slugify = (s) => s.toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
const photo = (id) => `https://images.pexels.com/photos/${id}/pexels-photo-${id}.jpeg?auto=compress&cs=tinysrgb&w=600`;
const daysAgo = (d) => new Date(Date.now() - d * 24 * 60 * 60 * 1000);

async function wipe() {
  // Children first, because of the links between tables.
  await db.orderEvent.deleteMany();
  await db.orderItem.deleteMany();
  await db.order.deleteMany();
  await db.couponRedemption.deleteMany();
  await db.coupon.deleteMany();
  await db.checkoutRequest.deleteMany();
  await db.preorderRecord.deleteMany();
  await db.deliverySlot.deleteMany();
  await db.serviceArea.deleteMany();
  await db.cartItem.deleteMany();
  await db.inventoryMovement.deleteMany();
  await db.productBatch.deleteMany();
  await db.productImage.deleteMany();
  await db.productTag.deleteMany();
  await db.product.updateMany({ data: { parentId: null } });
  await db.product.deleteMany();
  await db.subcategory.deleteMany();
  await db.category.deleteMany();
  await db.adminLog.deleteMany();
  await db.setting.deleteMany();
  await db.searchLog.deleteMany();
  await db.loyaltyTransaction.deleteMany();
  await db.stockAlert.deleteMany();
  await db.walletTransaction.deleteMany();
  await db.refund.deleteMany();
  await db.payment.deleteMany();
  await db.webhookEvent.deleteMany();
  await db.notificationDelivery.deleteMany();
  await db.notification.deleteMany();
  await db.passwordReset.deleteMany();
  await db.enquiry.deleteMany();
  await db.address.deleteMany();
  await db.session.deleteMany();
  await db.rateEvent.deleteMany();
  await db.user.deleteMany();
}

async function main() {
  await wipe();

  // ---- The client's categories (11 on sale + Non-Veg "Coming soon"; no dairy – Nadendla Farms does not sell dairy) ----
  for (const [i, c] of DEFAULT_CATEGORY_LIST.entries()) {
    await db.category.create({
      data: { id: c.id, name: c.name, emoji: c.emoji, status: c.status, perishable: c.perishable, description: c.description, sortOrder: (i + 1) * 10 },
    });
  }

  // ---- Test logins (phone / password) ----
  await db.user.create({ data: { name: "Admin", phone: ADMIN_PHONE, passwordHash: hashPassword(ADMIN_PASSWORD), role: "ADMIN" } });
  await db.user.create({ data: { name: "Test Delivery Partner", phone: "9000000010", passwordHash: hashPassword("delivery123"), role: "DELIVERY" } });
  const customer = await db.user.create({ data: { name: "Test Customer", phone: "9000000020", passwordHash: hashPassword("customer123"), role: "CUSTOMER" } });
  const testFarmer = await db.user.create({
    data: { name: "Test Farmer", phone: "9000000002", passwordHash: hashPassword("farmer123"), role: "FARMER", farmName: "Test Farm", verified: false },
  });

  if (DEMO) await demoData(customer.id, testFarmer.id);

  console.log("✅ Database ready.");
  console.log(`   ${DEFAULT_CATEGORY_LIST.length} categories (${DEFAULT_CATEGORY_LIST.filter((c) => c.status === "COMING_SOON").length} coming soon)`);
  console.log(`   Admin     ${ADMIN_PHONE} / ${process.env.ADMIN_PASSWORD ? "(password from .env)" : "admin123"}`);
  console.log("   Farmer    9000000002 / farmer123");
  console.log("   Delivery  9000000010 / delivery123");
  console.log(`   Customer  9000000020 / customer123${DEMO ? "  (₹500 sample wallet money)" : ""}`);
  console.log(DEMO
    ? "   SAMPLE products were added for testing – they show a \"Sample\" tag in the shop."
    : "   No products yet. Add real ones in the Farmer panel, or run  npm run db:setup:demo  for sample data.");
}

// ---------------------------------------------------------------------------
// SAMPLE DATA (only with --demo). Names, prices and stock are made up FOR TESTING and every
// product is saved with isSample = true, so the shop labels it clearly.
// ---------------------------------------------------------------------------
async function demoData(customerId, testFarmerId) {
  await db.user.update({ where: { id: customerId }, data: { walletBalance: 500 } });
  await db.walletTransaction.create({ data: { userId: customerId, amount: 500, type: "TOPUP", note: "Sample wallet money (demo data)" } });

  const farmers = {
    f1: testFarmerId,
    ...Object.fromEntries(await Promise.all([
      ["f2", "Sample Farmer B", "9000000003", "Sample Greens Farm", "Tenali (sample)", true],
      ["f3", "Sample Farmer C", "9000000004", "Sample Millet Farm", "Kurnool (sample)", true],
      ["f4", "Sample Farmer D", "9000000005", "Sample Honey Farm", "Araku (sample)", true],
      ["f5", "Sample Farmer E", "9000000006", "Sample Orchard", "Chittoor (sample)", false],
    ].map(async ([key, name, phone, farmName, location, verified]) => {
      const u = await db.user.create({ data: { name, phone, farmName, location, verified, passwordHash: hashPassword("farmer123"), role: "FARMER", speciality: "Sample data for testing" } });
      return [key, u.id];
    }))),
  };
  await db.user.update({ where: { id: testFarmerId }, data: { location: "Guntur (sample)", verified: true, speciality: "Sample data for testing" } });

  const millets = await db.subcategory.create({ data: { categoryId: "grains", name: "Millets", slug: "millets", sortOrder: 10 } });
  const dals = await db.subcategory.create({ data: { categoryId: "pulses", name: "Dals", slug: "dals", sortOrder: 10 } });

  // [name, category, price, mrp, unit, unitType, grams, stock, farmer, emoji, pexelsId, organic, tags, harvested days ago, subcategory]
  const rows = [
    ["Tomatoes", "vegetables", 32, 40, "500 g", "kg", 500, 40, "f1", "🍅", 533280, true, "featured,farmDirect,seasonal", 1],
    ["Country Brinjal", "vegetables", 28, 35, "500 g", "kg", 500, 25, "f1", "🍆", 3948546, true, "farmDirect", 1],
    ["Carrots", "vegetables", 45, 55, "500 g", "kg", 500, 30, "f1", "🥕", 175414, false, "featured", 2],
    ["Green Chillies (Mirchi)", "vegetables", 18, 20, "100 g", "kg", 100, 60, "f1", "🌶️", 12955689, true, "farmDirect", 1],
    ["Onions", "vegetables", 38, 38, "1 kg", "kg", 1000, 80, "f1", "🧅", 16583940, false, "featured", 4],
    ["Spinach", "leafy", 20, 25, "250 g", "kg", 250, 18, "f2", "🥬", 6824476, true, "featured,farmDirect", 0],
    ["Coriander Leaves", "leafy", 12, 15, "1 bunch", "bunch", null, 35, "f2", "🌿", 1751149, true, "farmDirect", 0],
    ["Gongura", "leafy", 15, 15, "1 bunch", "bunch", null, 0, "f2", "🥗", 7195272, true, "seasonal", 1],
    ["Marigold Flowers", "flowers", 40, 50, "250 g", "kg", 250, 30, "f2", "🌼", 12087682, true, "seasonal", 0],
    ["Bananas", "fruits", 55, 65, "1 dozen", "dozen", null, 22, "f5", "🍌", 2238316, false, "featured,seasonal", 2],
    ["Mangoes", "fruits", 140, 180, "1 kg", "kg", 1000, 15, "f5", "🥭", 7641473, false, "featured,seasonal", 1],
    ["Oranges", "fruits", 90, 110, "1 kg", "kg", 1000, 8, "f5", "🍊", 3021368, false, "seasonal", 3],
    ["Cashews", "dryfruits", 210, 260, "250 g", "kg", 250, 24, "f5", "🥜", 4663476, false, "", 25],
    ["Pumpkin Seeds", "seeds", 120, 120, "200 g", "kg", 200, 20, "f3", "🎃", null, false, "", 30],
    ["Korralu (Foxtail Millet)", "grains", 85, 100, "500 g", "kg", 500, 50, "f3", "🌾", 7420512, true, "featured,farmDirect", 20, millets.id],
    ["Ragi", "grains", 60, 70, "500 g", "kg", 500, 45, "f3", "🌱", 7420512, true, "farmDirect", 18, millets.id],
    ["Toor Dal", "pulses", 130, 150, "1 kg", "kg", 1000, 40, "f3", "🫘", 7420512, true, "farmDirect", 30, dals.id],
    ["Honey", "honey", 320, 400, "500 g", "kg", 500, 20, "f4", "🍯", 11284590, true, "featured,farmDirect", 10],
    ["Country Eggs", "eggs", 96, 110, "12 pcs", "piece", null, 35, "f4", "🥚", 2223238, true, "featured,farmDirect", 1],
    ["Cumin Seeds", "spices", 75, 90, "100 g", "kg", 100, 50, "f1", "🌿", null, true, "", 15],
  ];

  const created = {};
  for (const [name, category, price, mrp, unit, unitType, grams, stock, fk, emoji, pexelsId, organic, tags, days, subcategoryId] of rows) {
    const p = await db.product.create({
      data: {
        name, category, price, mrp, unit, unitType, weightGrams: grams, stock, emoji, organic, isSample: true,
        slug: slugify(`${name} ${unit}`), subcategoryId: subcategoryId ?? null,
        imageUrl: pexelsId ? photo(pexelsId) : null, harvestedAt: daysAgo(days), farmerId: farmers[fk], // no photo = the shop shows a placeholder
        tags: tags ? { create: tags.split(",").map((tag) => ({ tag: tag.toLowerCase() })) } : undefined,
      },
    });
    await db.inventoryMovement.create({ data: { productId: p.id, change: stock, stockAfter: stock, reason: "INITIAL", note: "Sample data" } });
    created[name] = p;
  }

  // One product with a description, specifications and extra photos, to test the product page.
  const tomato = created["Tomatoes"];
  await db.product.update({
    where: { id: tomato.id },
    data: {
      description: "SAMPLE DESCRIPTION for testing the product page. Replace it with the farmer's own words about this product.",
      specs: JSON.stringify([{ label: "Sample specification", value: "For testing only" }, { label: "Pack", value: "500 g" }]),
      images: { create: [{ url: `${photo(533280)}&h=600&fit=crop`, alt: "Sample second photo (same picture, to test the gallery)", sortOrder: 0 }] },
    },
  });

  // A second pack size of the tomatoes (unit selection on the product page).
  const kg = await db.product.create({
    data: {
      name: "Tomatoes", category: "vegetables", price: 60, mrp: 76, unit: "1 kg", unitType: "kg", weightGrams: 1000, stock: 20,
      emoji: "🍅", organic: true, isSample: true, slug: slugify("Tomatoes 1 kg"), imageUrl: photo(533280), harvestedAt: daysAgo(1),
      farmerId: farmers.f1, parentId: tomato.id,
    },
  });
  await db.inventoryMovement.create({ data: { productId: kg.id, change: 20, stockAfter: 20, reason: "INITIAL", note: "Sample data" } });

  // A "coming soon" and a "temporarily unavailable" product, to test those statuses.
  await db.product.update({ where: { id: created["Oranges"].id }, data: { availability: "UNAVAILABLE" } });
  const soon = await db.product.create({
    data: {
      name: "Strawberries", category: "fruits", price: 150, mrp: 150, unit: "250 g", unitType: "kg", weightGrams: 250, stock: 0, availability: "COMING_SOON",
      emoji: "🍓", isSample: true, slug: slugify("Strawberries 250 g"), imageUrl: null, farmerId: farmers.f5,
      // Sample pre-order settings, so the pre-order display can be tested (booking itself opens in Phase 6).
      preorderEnabled: true, preorderAvailableFrom: daysAgo(-30), preorderLimit: 50, preorderNote: "Sample pre-order for testing.",
    },
  });
  await db.inventoryMovement.create({ data: { productId: soon.id, change: 0, stockAfter: 0, reason: "INITIAL", note: "Sample data" } });

  // ONE SAMPLE harvest batch so the QR trace page can be tested: open /trace/NF-SAMPLE-001.
  await db.productBatch.create({
    data: {
      qrCode: "NF-SAMPLE-001", productId: tomato.id, harvestDate: new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate() - 1)),
      harvestTime: "06:30", farmLocation: "Guntur (sample)", originDetails: "SAMPLE RECORD for testing – not a real harvest.", quantity: 40,
    },
  });
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => db.$disconnect());
