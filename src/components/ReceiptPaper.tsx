import React from "react";
import { RECEIPT } from "@/lib/landingExample";
import { cn, formatBRL } from "@/lib/utils";

/** O cupom amarelo de exemplo, da página inicial e do login. `children` vai abaixo do total. */
export function ReceiptPaper({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <div className={cn("receipt-shadow w-full max-w-[25rem]", className)}>
      <div className="receipt bg-paper px-6 pb-14 pt-8 text-ink sm:px-8">
        <p className="display text-3xl">{RECEIPT.merchant}</p>
        <p className="mt-1 text-sm">Sábado, {RECEIPT.date}</p>

        <ul className="mt-5 space-y-1.5 border-y-2 border-dashed border-ink/40 py-4 text-[0.95rem]">
          {RECEIPT.items.map((item) => (
            <li key={item.label} className="flex justify-between gap-4">
              <span>{item.label}</span>
              <span>{formatBRL(item.cents)}</span>
            </li>
          ))}
        </ul>
        <p className="flex items-baseline justify-between pt-4 text-lg font-bold">
          <span>Total</span>
          <span>{formatBRL(RECEIPT.totalCents)}</span>
        </p>
        {children}
      </div>
    </div>
  );
}
