import type { Metadata, Viewport } from "next";
import { Archivo, Figtree } from "next/font/google";
import "./globals.css";
import { APP_NAME, APP_SLOGAN } from "@/lib/brand";

const figtree = Figtree({ subsets: ["latin"], variable: "--font-sans" });
// Condensada pelo eixo de largura: títulos e valores grandes (`.display`).
const archivo = Archivo({ subsets: ["latin"], axes: ["wdth"], variable: "--font-display" });

export const metadata: Metadata = {
  title: { default: `${APP_NAME}: seu dinheiro sem susto`, template: `%s | ${APP_NAME}` },
  description:
    `${APP_SLOGAN}. Controle suas despesas pessoais e os gastos do grupo: o app faz o racha, lê a nota e mostra para onde foi o dinheiro.`,
  manifest: "/manifest.json",
  icons: { icon: "/icon.svg", apple: "/apple-icon.png" },
};

export const viewport: Viewport = {
  themeColor: "#1f5acf",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={`${figtree.variable} ${archivo.variable}`}>
      <body className="font-sans">{children}</body>
    </html>
  );
}
