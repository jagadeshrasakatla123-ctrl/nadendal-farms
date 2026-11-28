// THE CLIENT'S CATEGORY LIST – used in two places:
//   - prisma/seed.mjs fills the Category table with it (npm run db:setup);
//   - the website fills an EMPTY Category table with it on first start (src/lib/catalog.ts).
// After that, categories live in the database and are managed by the admin (status ACTIVE /
// COMING_SOON / HIDDEN, name, order…). `examples` are the client's own product names.
// Plain JavaScript (not TypeScript) so the setup script can read it without extra tools.

const SOON = "We are preparing this section. Nothing can be ordered here yet.";

/** @type {{ id: string, name: string, emoji: string, status: "ACTIVE" | "COMING_SOON" | "HIDDEN", perishable: boolean, examples: string, description: string }[]} */
export const DEFAULT_CATEGORY_LIST = [
  { id: "vegetables", name: "Vegetables", emoji: "🥕", status: "ACTIVE", perishable: true, examples: "Tomato, Mirchi, Brinjal, Bitter Gourd, Bottle Gourd, Cucumber, Carrot, Cauliflower, Cabbage, Dondakaya, Onions and Capsicum" },
  { id: "leafy", name: "Leafy Vegetables", emoji: "🥬", status: "ACTIVE", perishable: true, examples: "Spinach, Coriander, Mint Leaves, Curry Leaves, Fenugreek Leaves and Gongura" },
  { id: "fruits", name: "Fruits", emoji: "🍎", status: "ACTIVE", perishable: true, examples: "Mangoes, Apple, Pineapple, Oranges, Grapes, Watermelon, Banana, Guava, Sapota, Strawberry and Dragon Fruit" },
  { id: "grains", name: "Grains", emoji: "🌾", status: "ACTIVE", perishable: false, examples: "Ragi, Jowar, Bajra, Korralu and Arikalu" },
  { id: "pulses", name: "Pulses", emoji: "🫘", status: "ACTIVE", perishable: false, examples: "Toor Dal, Moong Dal, Chana Dal, Red Masoor, Rajma, Urad Dal, Ulavalu, Soya Chunks and Alasandalu" },
  { id: "flowers", name: "Flowers", emoji: "🌼", status: "ACTIVE", perishable: true, examples: "Rose, Marigold, Chrysanthemum and Chandanam Flowers" },
  { id: "eggs", name: "Eggs", emoji: "🥚", status: "ACTIVE", perishable: true, examples: "Country Eggs and Poultry Eggs" },
  { id: "dryfruits", name: "Dry Fruits", emoji: "🥜", status: "ACTIVE", perishable: false, examples: "Almonds, Cashews, Walnuts, Pistachios, Raisins, Dates and Figs" },
  { id: "seeds", name: "Seeds", emoji: "🌻", status: "ACTIVE", perishable: false, examples: "Pumpkin Seeds, Sunflower Seeds, Muskmelon Seeds, Flax Seeds, Watermelon Seeds and Chia Seeds" },
  { id: "spices", name: "Spices", emoji: "🌶️", status: "ACTIVE", perishable: false, examples: "Mustard Seeds, Cumin Seeds, Fenugreek Seeds, Carom Seeds and Nigella Seeds" },
  { id: "honey", name: "Honey", emoji: "🍯", status: "ACTIVE", perishable: false, examples: "Honey" },
  { id: "non-veg", name: "Non-Veg", emoji: "🍗", status: "COMING_SOON", perishable: false, examples: "" },
].map((c) => ({ ...c, description: c.status === "COMING_SOON" ? SOON : c.examples === c.name ? "" : `${c.examples}.` }));
