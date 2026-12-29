import React from "react";
import { cn, formatBRL } from "@/lib/utils";

// Conferidas para daltonismo. As claras não têm contraste sobre o branco: a tabela do ChartCard é obrigatória.
export const CHART = {
  income: "#0b7a52",
  expense: "#f08a6c",
  main: "#1f5acf",
  second: "#f2a600",
  context: "#7d879b",
  grid: "oklch(0.91 0.01 262)",
};

export const X_AXIS = { fontSize: 12, tickLine: false, axisLine: false } as const;
export const Y_AXIS = {
  ...X_AXIS,
  width: 58,
  tickFormatter: (cents: number) =>
    Math.abs(cents) >= 1_000_000 ? `${(cents / 100_000).toLocaleString("pt-BR")} mil` : (cents / 100).toLocaleString("pt-BR"),
};
export const TOOLTIP = {
  cursor: { fill: "oklch(0.972 0.006 262)" },
  formatter: (cents: unknown) => formatBRL(Number(cents)),
  itemStyle: { color: "inherit" },
};
export const legendText = (name: string) => <span className="text-sm text-ink">{name}</span>;

interface Props {
  title: string;
  subtitle?: string;
  /** Número que resume o gráfico. */
  headline?: React.ReactNode;
  /** Primeira coluna é o nome da linha; valores em centavos, `null` quando não há. */
  table: { headers: string[]; rows: [string, ...(number | null)[]][] };
  /** Com texto, mostra o texto no lugar do gráfico. */
  empty?: string | false;
  action?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}

export function ChartCard({ title, subtitle, headline, table, empty, action, className, children }: Props) {
  return (
    <section className={cn("card min-w-0", className)}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="card-title">{title}</h2>
          {headline}
          {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
        </div>
        {action}
      </div>
      {empty ? (
        <p className="py-14 text-center text-sm text-muted">{empty}</p>
      ) : (
        <>
          <div className="mt-4 h-64">{children}</div>
          <details className="mt-3">
            <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-brand">
              Ver os números em tabela
            </summary>
            <div className="max-h-80 overflow-auto" tabIndex={0} role="region" aria-label={`Tabela: ${title}`}>
              <table className="w-full text-right text-sm">
                <thead className="text-muted">
                  <tr>
                    {table.headers.map((header, i) => (
                      <th key={header} scope="col" className={cn("py-2 font-medium", i === 0 ? "text-left" : "pl-3")}>
                        {header}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {table.rows.map(([label, ...values]) => (
                    <tr key={label} className="whitespace-nowrap">
                      <th scope="row" className="py-2 text-left font-medium">
                        {label}
                      </th>
                      {values.map((cents, i) => (
                        <td key={table.headers[i + 1]} className={cn("py-2 pl-3", cents !== null && cents < 0 && "text-outflow")}>
                          {cents === null ? "Sem valor" : formatBRL(cents)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </>
      )}
    </section>
  );
}
