import React from "react";
import { cn } from "@/lib/utils";

/** Valor escrito direto no cupom, nas janelas de lançamento rápido. */
export function ReceiptAmount({
  id,
  label = "Quanto foi?",
  autoFocus = true,
  readOnly = false,
  value,
  onChange,
  children,
}: {
  id: string;
  label?: string;
  autoFocus?: boolean;
  readOnly?: boolean;
  value: string;
  onChange: (value: string) => void;
  children?: React.ReactNode;
}) {
  return (
    <div className="receipt bg-paper px-5 pb-8 pt-4">
      <label htmlFor={id} className="text-sm font-semibold">
        {label}
      </label>
      <div className="mt-1 flex items-baseline gap-2 border-b-2 border-dashed border-ink/50 pb-2 focus-within:border-solid focus-within:border-ink">
        <span className="display text-3xl">R$</span>
        <input
          id={id}
          inputMode="decimal"
          autoComplete="off"
          data-autofocus={autoFocus || undefined}
          placeholder="0,00"
          readOnly={readOnly}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={cn(
            "display h-16 w-full min-w-0 bg-transparent placeholder:text-ink/60 focus:outline-none",
            // Valor comprido encolhe para caber inteiro na nota.
            value.length > 10 ? "text-4xl" : value.length > 7 ? "text-5xl" : "text-6xl"
          )}
        />
      </div>
      {children}
    </div>
  );
}
