"use client";

import React, { useEffect, useId, useRef, useState } from "react";

/** Escolha única em um toque. No celular, uma linha que desliza; no computador, todas à vista. */
export function ChoiceChips({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
}) {
  const name = useId();
  const row = useRef<HTMLDivElement>(null);
  // A que já vem marcada abre a linha: no fim, ficaria escondida no celular.
  const [firstValue] = useState(value);
  const ordered = [...options].sort((a, b) => Number(b.value === firstValue) - Number(a.value === firstValue));

  useEffect(() => {
    row.current?.querySelector("input:checked")?.parentElement?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [value]);

  return (
    <fieldset className="min-w-0">
      <legend className="label">{label}</legend>
      <div ref={row} className="no-scrollbar -mx-5 -my-1 flex gap-2 scroll-px-5 overflow-x-auto scroll-smooth px-5 py-1 motion-reduce:scroll-auto sm:mx-0 sm:flex-wrap sm:px-1">
        {ordered.map((option) => (
          <label
            key={option.value}
            className="relative flex min-h-11 max-w-[80%] shrink-0 cursor-pointer items-center rounded-full border border-line px-4 text-sm font-medium transition-colors duration-100 hover:bg-surface has-[:checked]:border-ink has-[:checked]:bg-ink has-[:checked]:text-white has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand"
          >
            <input
              type="radio"
              name={name}
              checked={option.value === value}
              onChange={() => onChange(option.value)}
              className="sr-only"
            />
            <span className="truncate">{option.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
