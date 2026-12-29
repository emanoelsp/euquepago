import React from "react";
import { formatBRL, formatPercent } from "@/lib/utils";

interface Item {
  id: string;
  name: string;
  amountCents: number;
  icon?: React.ReactNode;
}

/** Partes de um total, da maior para a menor. Uma cor só: quem diferencia é o nome e o tamanho. */
export function RankedBars({ title, items, empty }: { title: string; items: Item[]; empty: string }) {
  const total = items.reduce((sum, item) => sum + item.amountCents, 0);
  const largest = Math.max(...items.map((item) => item.amountCents), 1);
  return (
    <section className="card min-w-0">
      <h2 className="card-title">{title}</h2>
      {items.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted">{empty}</p>
      ) : (
        <ul className="mt-4 space-y-4">
          {items.map((item) => (
            <li key={item.id} className="flex items-center gap-3">
              {item.icon}
              <div className="min-w-0 flex-1">
                <div className="flex justify-between gap-3 text-sm">
                  <span className="truncate font-medium">{item.name}</span>
                  <span className="shrink-0 font-semibold">
                    {formatBRL(item.amountCents)}{" "}
                    <span className="font-normal text-muted">
                      {formatPercent(total > 0 ? (item.amountCents / total) * 100 : 0)}
                    </span>
                  </span>
                </div>
                <div className="mt-1.5 h-4" aria-hidden="true">
                  <div className="h-full rounded-r bg-brand" style={{ width: `${(item.amountCents / largest) * 100}%` }} />
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
