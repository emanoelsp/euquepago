import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Telas que se juntaram a outra; `?grupo=` segue junto.
  redirects: async () =>
    [
      ["/vai-pro-racha", "/e-pra-rachar"],
      ["/grupos", "/e-pra-rachar"],
      ["/relatorios/categorias", "/relatorios"],
      ["/relatorios/comparativo", "/relatorios"],
    ].map(([source, destination]) => ({ source, destination, permanent: true })),
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
