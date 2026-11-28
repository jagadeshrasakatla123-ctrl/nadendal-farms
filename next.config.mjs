/** @type {import('next').NextConfig} */

// Security headers for every page and API answer.
// Content-Security-Policy: the parts that cannot break anything are ENFORCED (no plugins, no <base> tricks, no
// framing by other websites, forms only post to this site). The full policy (which scripts, images and connections
// are allowed, including Razorpay's checkout) is sent as REPORT-ONLY first: the browser console shows anything it
// would block, without blocking it. Switch it to enforced after a Razorpay test-key payment shows no reports.
const RAZORPAY = "https://checkout.razorpay.com https://api.razorpay.com https://*.razorpay.com";
const cspEnforced = "object-src 'none'; base-uri 'self'; frame-ancestors 'self'; form-action 'self' https://api.razorpay.com";
const cspFull = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === "production" ? "" : " 'unsafe-eval'"} ${RAZORPAY}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://images.pexels.com https://*.razorpay.com",
  "font-src 'self' data:",
  `connect-src 'self' ${RAZORPAY}`,
  `frame-src ${RAZORPAY}`,
  cspEnforced,
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: cspEnforced },
  { key: "Content-Security-Policy-Report-Only", value: cspFull },
  // HTTPS only (the live site). Browsers ignore this header on plain http://localhost.
  ...(process.env.NODE_ENV === "production" ? [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }] : []),
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(), payment=(self \"https://checkout.razorpay.com\")" },
];

const nextConfig = {
  poweredByHeader: false,
  experimental: {
    // Farmers upload harvest photos through forms (default limit is only 1 MB)
    serverActions: { bodySizeLimit: "6mb" },
  },
  images: {
    // Product photos are resized and compressed by Next.js for each screen size.
    // Allowed sources: free Pexels stock photos and the farmers' own uploads (/api/uploads/...).
    remotePatterns: [{ protocol: "https", hostname: "images.pexels.com" }],
    formats: ["image/avif", "image/webp"],
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};
export default nextConfig;
