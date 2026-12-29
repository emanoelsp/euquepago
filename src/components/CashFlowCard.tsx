import { CHART } from "@/components/ui/ChartCard";
import type { PeriodMetrics } from "@/lib/finance/analytics";
import { cn, formatBRL } from "@/lib/utils";

/** O que entrou contra o que saiu, na mesma escala. */
export function CashFlowCard({ metrics }: { metrics: PeriodMetrics }) {
  const scale = Math.max(metrics.totalIncomeCents, metrics.totalExpenseCents, 1);
  const isShort = metrics.balanceCents < 0;
  const rows = [
    {
      label: "Entrou",
      cents: metrics.totalIncomeCents,
      color: CHART.income,
      detail: metrics.pendingIncomeCents > 0 ? `${formatBRL(metrics.pendingIncomeCents)} a receber, fora da conta` : null,
    },
    {
      label: "Saiu",
      cents: metrics.totalExpenseCents,
      color: CHART.expense,
      detail: metrics.pendingExpenseCents > 0 ? `${formatBRL(metrics.pendingExpenseCents)} ainda falta pagar` : null,
    },
  ];
  return (
    <section className="card min-w-0 lg:col-span-2">
      <h2 className="card-title">{isShort ? "Falta no mês" : "Sobra no mês"}</h2>
      <p className={cn("display mt-3 text-5xl", isShort && "text-outflow")}>{formatBRL(Math.abs(metrics.balanceCents))}</p>
      <ul className="mt-6 space-y-6">
        {rows.map((row) => (
          <li key={row.label}>
            <div className="flex items-baseline justify-between gap-3">
              <span className="font-medium">{row.label}</span>
              <span className="text-lg font-semibold">{formatBRL(row.cents)}</span>
            </div>
            <div className="mt-1.5 h-6" aria-hidden="true">
              <div className="h-full rounded-r" style={{ width: `${(row.cents / scale) * 100}%`, backgroundColor: row.color }} />
            </div>
            {row.detail && <p className="mt-1.5 text-sm text-muted">{row.detail}</p>}
          </li>
        ))}
      </ul>
    </section>
  );
}
