// SITE SETTINGS – brand text and contact details in ONE place.
// Leave a value as "" and the website shows a "Coming soon" tag instead of a fake number or link.
// When the client sends real details, fill them in here and every page updates.

export const SITE = {
  name: "Nadendla Farms",
  tagline: "Fresh, traceable produce straight from farmers to your kitchen.",

  contact: {
    phone: "", // e.g. "+91 90000 00000"
    whatsapp: "", // digits only with country code, e.g. "919000000000"
    email: "", // e.g. "hello@nadendlafarms.in"
    address: "", // registered business address
    hours: "", // e.g. "Mon–Sat, 8 am – 8 pm"
  },

  // Shown at the very top of every page ONLY while sample products (npm run db:setup:demo) are on sale.
  // It disappears by itself when there are no sample products. Set to "" to never show it.
  demoNotice: "Sample data: products marked “Sample” – with their prices and farmers – are test data, not real listings.",

  // About page. Empty values show a "To be provided by Nadendla Farms" note instead of made-up text.
  about: {
    story: "", // the founders' / farm's own story
    founded: "", // e.g. "2024"
    region: "Andhra Pradesh", // kept from the existing home-page banner text
  },

  // Legal details used on the Privacy, Terms and Refund pages. Fill in before launch.
  legal: {
    businessName: "", // registered business / legal entity name
    gstin: "",
    grievanceOfficer: "", // name and contact of the grievance officer
    jurisdiction: "", // e.g. "courts at Guntur, Andhra Pradesh"
    lastUpdated: "", // e.g. "1 December 2026"
  },

  // Home page banner. Year-round text only; change it here for seasonal campaigns.
  hero: {
    eyebrow: "From farms in Andhra Pradesh",
    title: "Harvested fresh, packed by the farmer who grew it",
    text: "Every product shows who grew it, where, and when it was harvested.",
    primary: { label: "Shop vegetables", href: "/category/vegetables" },
    secondary: { label: "Meet the farmers", href: "/#farmers" },
  },
} as const;

export const hasValue = (v: string) => v.trim().length > 0;
