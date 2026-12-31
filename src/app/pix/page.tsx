"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Check, Copy } from "lucide-react";
import { buildPixCode, readPixLink, type PixLink } from "@/lib/finance/pix";
import { formatBRL } from "@/lib/utils";

/** Aberta pela mensagem do WhatsApp, por quem nem tem conta: copia o Pix em um toque. Nada daqui vai para o servidor. */
export default function PixPage() {
  const [pix, setPix] = useState<PixLink | "missing" | null>(null);
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const read = () => setPix(readPixLink(window.location.hash) ?? "missing");
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);

  const content = () => {
    if (pix === null) return <div role="status" aria-label="Abrindo o Pix" className="skeleton h-80" />;
    if (pix === "missing") {
      return (
        <div className="receipt bg-paper px-6 pb-12 pt-6">
          <h1 className="display text-5xl">Cadê o Pix?</h1>
          <p className="mt-3 text-pretty">O link veio incompleto. Abra de novo pela mensagem ou peça outro.</p>
        </div>
      );
    }
    const code = buildPixCode(pix);
    const text = code ?? pix.pixKey;
    const copy = async () => {
      try {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        setFailed(false);
      } catch {
        setFailed(true);
      }
    };
    return (
      <div className="receipt bg-paper px-6 pb-12 pt-6">
        <h1 className="break-words text-lg font-semibold">Pix pra {pix.receiverName}</h1>
        <p className="display mt-1 text-6xl">{formatBRL(pix.amountCents)}</p>
        <p className="mt-4 break-all border-t-2 border-dashed border-ink/40 pt-4 text-sm">Chave: {pix.pixKey}</p>
        {pix.isNoted && (
          <p className="mt-3 rounded-xl bg-white p-3 text-sm font-medium text-outflow">
            Quem criou o grupo anotou esta chave, e {pix.receiverName} ainda não confirmou. Pergunte antes de pagar.
          </p>
        )}
        <button onClick={copy} className="btn mt-4 min-h-16 w-full bg-ink text-lg text-white hover:bg-ink-soft">
          {copied ? <Check className="h-5 w-5" /> : <Copy className="h-5 w-5" />}
          {copied ? "Copiado" : code ? "Copiar Pix" : "Copiar chave Pix"}
        </button>
        <p aria-live="polite" className="mt-3 text-pretty text-sm">
          {failed ? (
            <>
              O navegador não deixou copiar. Segure o dedo no código:
              <span className="mt-2 block select-all break-all rounded-xl bg-white p-3">{text}</span>
            </>
          ) : (
            <>
              {code ? "No app do seu banco, escolha Pix copia e cola: o valor já vai junto." : "No app do seu banco, cole a chave e digite o valor."}{" "}
              Antes de confirmar, veja se o nome é o de {pix.receiverName}.
            </>
          )}
        </p>
      </div>
    );
  };

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-brand p-4">
      <div className="w-full max-w-md">{content()}</div>
      <Link href="/" className="on-color flex min-h-11 items-center text-sm font-semibold text-white underline underline-offset-4">
        Conhecer o Eu que pago
      </Link>
    </main>
  );
}
