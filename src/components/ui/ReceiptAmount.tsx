import React from "react";

/** Valor escrito direto no cupom, nas janelas de lançamento rápido. */
export function ReceiptAmount({
  id,
  label = "Quanto foi?",
  autoFocus = true,
  value,
  onChange,
  children,
}: {
  id: string;
  label?: string;
  autoFocus?: boolean;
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
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="display w-full min-w-0 bg-transparent text-6xl placeholder:text-ink/60 focus:outline-none"
        />
      </div>
      {children}
    </div>
  );
}
