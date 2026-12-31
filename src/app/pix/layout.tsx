import type { Metadata } from "next";

export const metadata: Metadata = { title: "Copiar Pix", robots: { index: false } };

export default function PixLayout({ children }: { children: React.ReactNode }) {
  return children;
}
