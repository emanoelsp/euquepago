import React from "react";
import { cn, formatBRL, formatPercent } from "@/lib/utils";

interface Item {
  id: string;
  name: string;
  amountCents: number;
}

/** Partes de um total, da maior para a menor. Uma cor só: quem diferencia é o nome e o tamanho. */
export function RankedBars({
  title,
  items,
  empty,
  selectedId,
  onSelect,
}: {
  title: string;
  items: Item[];
  empty: string;
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const total = items.reduce((sum, item) => sum + item.amountCents, 0);
  const largest = Math.max(...items.map((item) => item.amountCents), 1);
  return (
    <section className="card min-w-0">
      <h2 className="card-title">{title}</h2>
      {items.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted">{empty}</p>
      ) : (
        <ul className="mt-2">
          {items.map((item) => (
            <li key={item.id}>
              <button
                onClick={() => onSelect(item.id)}
                aria-pressed={selectedId === item.id}
                className={cn(
                  "-mx-2 block w-[calc(100%+1rem)] rounded-xl px-2 py-2 text-left transition-colors duration-100 hover:bg-surface",
                  selectedId === item.id && "bg-surface"
                )}
              >
                <span className="flex justify-between gap-3">
                  <span className="truncate font-medium">{item.name}</span>
                  <span className="shrink-0 font-semibold">
                    {formatBRL(item.amountCents)}{" "}
                    <span className="font-normal text-muted">{formatPercent(total > 0 ? (item.amountCents / total) * 100 : 0)}</span>
                  </span>
                </span>
                <span className="mt-1.5 block h-4" aria-hidden="true">
                  <span className="block h-full rounded-r bg-brand" style={{ width: `${(item.amountCents / largest) * 100}%` }} />
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
