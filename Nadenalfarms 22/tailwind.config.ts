import type { Config } from "tailwindcss";

// NADENDLA FARMS DESIGN TOKENS
// All colours are built around the logo green (#476E19).
// Every text colour below passes WCAG AA contrast on the background it is used with.
// Older names (forest, leaf, cream, earth) are kept so existing class names still work.

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: { DEFAULT: "#476E19", dark: "#3A5A14", 50: "#EFF5E4" }, // logo green – buttons, links (6.0:1 with white)
        forest: { DEFAULT: "#24380D", dark: "#1A2909", light: "#3A5A14" }, // header bar, footer (12.8:1 with white)
        leaf: { DEFAULT: "#8DB45A", light: "#EFF5E4", dark: "#3A5A14" },
        turmeric: { DEFAULT: "#F7B500", 50: "#FFF4D6", ink: "#7A4A12" }, // offers, "harvested today", coming-soon tags
        chilli: "#C2410C", // discount badges, low stock (5.2:1 with white)
        danger: { DEFAULT: "#B91C1C", 50: "#FEF2F2" }, // errors, cancel
        ink: "#17241B", // main text
        muted: "#56655B", // secondary text (5.8:1 on page)
        page: "#F6F8F3", // page background
        line: "#E2E8DE", // borders
        cream: { DEFAULT: "#FBF6EA", dark: "#F1E8D0" }, // farm-story sections
        earth: { DEFAULT: "#56655B", light: "#8A968D", dark: "#3D4A41" }, // old name for muted text
      },
      fontFamily: {
        sans: ["var(--font-sans)", "system-ui", "-apple-system", "Segoe UI", "sans-serif"],
        display: ["var(--font-sans)", "system-ui", "sans-serif"],
      },
      boxShadow: {
        card: "0 1px 2px rgba(23,36,27,0.04), 0 4px 16px rgba(23,36,27,0.06)",
        pop: "0 12px 32px rgba(23,36,27,0.18)",
        bar: "0 -6px 18px rgba(23,36,27,0.08)",
      },
      // LIGHTWEIGHT ANIMATIONS – only opacity and transform (cheap for phones).
      // Everything is switched off for people who ask their phone for reduced motion (globals.css).
      keyframes: {
        // opacity only: a transform here would break position:fixed bars inside pages while it runs
        "page-in": { from: { opacity: "0" }, to: { opacity: "1" } },
        "fade-in": { from: { opacity: "0" }, to: { opacity: "1" } },
        "slide-in-right": { from: { transform: "translateX(100%)" }, to: { transform: "none" } },
        "sheet-up": { from: { transform: "translateY(100%)" }, to: { transform: "none" } },
        pop: { "0%": { transform: "scale(1)" }, "40%": { transform: "scale(1.18)" }, "100%": { transform: "scale(1)" } },
        "toast-in": { from: { opacity: "0", transform: "translateY(12px) scale(0.98)" }, to: { opacity: "1", transform: "none" } },
        "heart-pop": { "0%": { transform: "scale(1)" }, "35%": { transform: "scale(1.3)" }, "100%": { transform: "scale(1)" } },
        shimmer: { from: { backgroundPosition: "-400px 0" }, to: { backgroundPosition: "400px 0" } },
        "scan-line": { "0%, 100%": { top: "3%" }, "50%": { top: "95%" } }, // tiny element, so moving "top" is cheap
      },
      animation: {
        "page-in": "page-in 280ms ease-out backwards", // backwards: nothing stays applied after it ends
        "fade-in": "fade-in 200ms ease-out both",
        "slide-in-right": "slide-in-right 260ms cubic-bezier(0.22,1,0.36,1) both",
        "sheet-up": "sheet-up 280ms cubic-bezier(0.22,1,0.36,1) both",
        pop: "pop 320ms ease-out",
        "toast-in": "toast-in 220ms ease-out both",
        "heart-pop": "heart-pop 360ms ease-out",
        shimmer: "shimmer 1.3s linear infinite",
        "scan-line": "scan-line 2.4s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};
export default config;
