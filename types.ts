// Shapes of the data the website works with.
// The database (prisma/schema.prisma) stores them; these types are what
// the pages receive after the server has read the database.

// Category ids come from the database (Category table), e.g. "vegetables", "pulses".
export type CategoryId = string;

// Tags are free words saved per product (ProductTag table). "featured", "farmDirect" and "seasonal"
// are used by the home page; anything else helps search.
export type Tag = string;

export type Role = "CUSTOMER" | "FARMER" | "DELIVERY" | "STAFF" | "ADMIN";

export interface Farmer {
  id: string;
  name: string;
  farm: string;
  location: string;
  speciality: string;
  verified: boolean;
  yearsFarming: number;
  photoUrl: string | null;
}

/** A category as the pages see it (from the Category table). */
export interface CategoryInfo {
  id: string;
  name: string;
  description: string;
  emoji: string;
  imageUrl: string | null;
  status: "ACTIVE" | "COMING_SOON";
  perishable: boolean;
  subcategories: { id: string; name: string; slug: string }[];
}

/**
 * A product as the shop pages see it. Kept small because every page loads the whole list
 * (for the cart and quick search); the full description, specifications and batches are loaded
 * only on the product page (see getProductDetail in src/lib/catalog.ts).
 */
export interface Product {
  id: string;
  slug: string;
  sku: string | null;
  name: string;
  summary: string; // first part of the description (for quick view and search)
  category: CategoryId;
  subcategoryId: string | null;
  price: number;
  mrp: number;
  unit: string;
  unitType: string;
  weightGrams: number | null;
  stock: number;
  availability: "AVAILABLE" | "COMING_SOON" | "UNAVAILABLE";
  farmerId: string;
  imageUrl: string | null;
  images: string[]; // all photos in gallery order (main photo first)
  emoji: string;
  organic: boolean;
  tags: Tag[];
  harvestedDaysAgo: number;
  perishable: boolean;
  isSample: boolean;
  parentId: string | null; // set when this is another pack size of a main product
  createdAt: number; // milliseconds, for "Newest first"
  /** Best-seller position over the last 30 days of real orders (1 = most sold). Missing/null = no sales yet. */
  salesRank?: number | null;
  /** Set when the seller opened this product for pre-order (booking itself opens in Phase 6). */
  preorder?: { availableFrom: number | null; note: string; limit: number | null } | null;
}

/** The logged-in person, as the pages see them. */
export interface SessionUser {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  role: Role;
  approved: boolean;
  walletBalance: number;
  /** STAFF only: admin-dashboard permissions (see src/lib/staff.ts) */
  permissions?: string[];
  /** unread notifications (filled in by the page layout) */
  unread?: number;
  /** no earlier orders yet – free delivery is possible (filled in by the page layout; the checkout decides for real) */
  firstOrder?: boolean;
}

/** A saved delivery address (the Address table). */
export interface SavedAddress {
  id: string;
  label: string;
  name: string;
  phone: string;
  house: string;
  street: string;
  area: string;
  landmark: string;
  city: string;
  state: string;
  pin: string;
  instructions: string;
  isDefault: boolean;
}
