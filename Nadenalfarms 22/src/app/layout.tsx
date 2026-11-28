import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { CatalogProvider } from "@/context/CatalogContext";
import { CartProvider } from "@/context/CartContext";
import { ToastProvider } from "@/context/ToastContext";
import { WishlistProvider } from "@/context/WishlistContext";
import { LocationProvider } from "@/context/LocationContext";
import { QuickViewProvider } from "@/context/QuickViewContext";
import LocationPicker from "@/components/LocationPicker";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import CartDrawer from "@/components/CartDrawer";
import BottomNav from "@/components/BottomNav";
import CartBar from "@/components/CartBar";
import { getCatalog } from "@/lib/catalog";
import { getUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { isFirstOrder } from "@/lib/checkout";
import { SITE } from "@/lib/site";

// One modern, very readable font for the whole site. Next.js downloads it once when the
// app starts and serves it from our own server, so pages load fast.
const sans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
  variable: "--font-sans",
});

export const metadata: Metadata = {
  title: { default: `${SITE.name} – Fresh from the farm`, template: `%s · ${SITE.name}` },
  description: "Buy fresh, traceable vegetables, fruits, grains, pulses, honey, flowers, eggs and more directly from farmers.",
  // Browser-tab and phone home-screen icons come from src/app/icon.png and src/app/apple-icon.png.
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#476E19" };

// Always read fresh data from the database (stock and prices change often).
export const dynamic = "force-dynamic";

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [{ products, farmers, categories }, sessionUser] = await Promise.all([getCatalog(), getUser()]);
  const user = sessionUser
    ? { ...sessionUser, unread: await db.notification.count({ where: { userId: sessionUser.id, readAt: null } }), firstOrder: await isFirstOrder(db, sessionUser.id) }
    : null;
  return (
    <html lang="en" className={sans.variable}>
      <body>
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[100] focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:font-bold">
          Skip to content
        </a>
        <CatalogProvider products={products} farmers={farmers} user={user} categories={categories}>
          <ToastProvider>
            <LocationProvider>
              <WishlistProvider>
                <CartProvider>
                  <QuickViewProvider>
                  <Header />
                  {/* Extra space at the bottom on phones so the bottom bar never covers content */}
                  <main id="main" className="min-h-[60vh] pb-32 md:pb-0">{children}</main>
                  <Footer categories={categories} />
                  <CartDrawer />
                  <CartBar />
                  <BottomNav />
                  <LocationPicker />
                  </QuickViewProvider>
                </CartProvider>
              </WishlistProvider>
            </LocationProvider>
          </ToastProvider>
        </CatalogProvider>
      </body>
    </html>
  );
}
