import type { NextConfig } from "next";

const api = process.env.API_INTERNAL_URL ?? "http://localhost:4000";

const nextConfig: NextConfig = {
  // The browser only ever talks to this site; /api is forwarded to the NestJS API.
  // This keeps the session cookie first-party even when the API is hosted elsewhere.
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${api}/:path*` }];
  },
  images: { unoptimized: true },
  poweredByHeader: false,
};

export default nextConfig;
