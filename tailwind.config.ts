import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/components/**/*.{js,ts,jsx,tsx,mdx}", "./src/app/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      fontFamily: { sans: ["var(--font-sans)", "system-ui", "sans-serif"] },
      colors: {
        ink: { DEFAULT: "oklch(0.26 0.055 262 / <alpha-value>)", soft: "oklch(0.36 0.06 262 / <alpha-value>)" },
        muted: "oklch(0.49 0.025 262 / <alpha-value>)",
        line: "oklch(0.91 0.01 262 / <alpha-value>)",
        surface: "oklch(0.972 0.006 262 / <alpha-value>)",
        brand: {
          DEFAULT: "oklch(0.5 0.19 262 / <alpha-value>)",
          strong: "oklch(0.43 0.18 262 / <alpha-value>)",
          tint: "oklch(0.955 0.02 262 / <alpha-value>)",
        },
        // Papel de cupom: notas, item ativo e valor em destaque. Texto por cima é sempre `ink`.
        paper: "oklch(0.9 0.17 97 / <alpha-value>)",
        // Entradas, saídas e o que ainda está por vir: sempre com texto junto, nunca só a cor.
        inflow: {
          DEFAULT: "oklch(0.48 0.115 160 / <alpha-value>)",
          tint: "oklch(0.955 0.035 160 / <alpha-value>)",
          bright: "oklch(0.83 0.15 160 / <alpha-value>)",
        },
        outflow: { DEFAULT: "oklch(0.52 0.18 28 / <alpha-value>)", tint: "oklch(0.96 0.02 28 / <alpha-value>)" },
        pending: {
          DEFAULT: "oklch(0.49 0.105 65 / <alpha-value>)",
          tint: "oklch(0.96 0.04 85 / <alpha-value>)",
          bright: "oklch(0.83 0.14 80 / <alpha-value>)",
        },
      },
    },
  },
  plugins: [],
};

export default config;
