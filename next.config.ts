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
};

export default nextConfig;