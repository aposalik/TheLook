import type { NextConfig } from "next";
import path from "path";

const nextConfig: NextConfig = {
  // Pin the workspace root so Turbopack ignores stray parent lockfiles.
  turbopack: { root: path.resolve(__dirname) },
  // sharp opens these itself, so the build cannot see that the route needs them.
  outputFileTracingIncludes: { "/api/stylist/rerank": ["./assets/fonts/**/*"] },
  // The demo garments used to be PNGs, and browsers may still hold saved looks that point at them.
  redirects: async () => [{ source: "/cutouts/:name.png", destination: "/cutouts/:name.webp", permanent: true }],
  // Public share links carry their secret in the URL and must stop working the moment they are revoked.
  headers: async () => [{
    source: "/l/:path*",
    headers: [
      { key: "Cache-Control", value: "private, no-store, max-age=0" },
      { key: "Referrer-Policy", value: "no-referrer" },
      { key: "X-Robots-Tag", value: "noindex, nofollow" },
    ],
  }],
};

export default nextConfig;
