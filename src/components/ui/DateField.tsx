import React from "react";
import { cn } from "@/lib/utils";

interface Props {
  id: string;
  label: string;
  value: string;
  onChange: (dateISO: string) => void;
  className?: string;
}

/** Data sempre preenchida: "limpar" do navegador não apaga o que estava. */
export function DateField({ id, label, value, onChange, className }: Props) {
  return (
    <div className={cn("min-w-0", className)}>
      <label htmlFor={id} className="label">
        {label}
      </label>
      <input
        id={id}
        type="date"
        required
        min="2000-01-01"
        max="2099-12-31"
        value={value}
        onChange={(e) => e.target.value && onChange(e.target.value)}
        className="field"
      />
    </div>
  );
}
