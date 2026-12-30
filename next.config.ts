import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  redirects: async () => [{ source: "/vai-pro-racha", destination: "/e-pra-rachar", permanent: true }],
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
