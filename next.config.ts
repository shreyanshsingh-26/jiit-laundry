import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  allowedDevOrigins: ['172.16.96.250', 'localhost:3001'],
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "tddxmvpxewqissasyjcb.supabase.co",
        pathname: "/storage/v1/object/public/**",
      },
    ],
  },
  // ── PWA Service Worker headers (required for push notifications) ──
  async headers() {
    return [
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Type", value: "application/javascript" },
        ],
      },
    ];
  },
};

export default nextConfig;