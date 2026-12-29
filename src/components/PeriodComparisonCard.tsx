import type { Period, PeriodComparison, ReportMode } from "@/lib/finance/reports";
import { cn, formatBRL, formatDateBR, formatMonthLabel, formatPercent } from "@/lib/utils";

function describe(period: Period, mode: ReportMode, isPartial: boolean): string {
  if (mode === "custom") return `${formatDateBR(period.startISO)} a ${formatDateBR(period.endISO)}`;
  const name = mode === "monthly" ? formatMonthLabel(period.startISO.slice(0, 7)) : period.startISO.slice(0, 4);
  return isPartial ? `${name}, até ${formatDateBR(period.endISO).slice(0, 5)}` : name;
}

interface Props {
  comparison: PeriodComparison | null;
  mode: ReportMode;
}

export function PeriodComparisonCard({ comparison, mode }: Props) {
  if (!comparison) {
    return (
      <section className="card">
        <h2 className="card-title">Comparado ao período anterior</h2>
        <p className="py-8 text-center text-sm text-muted">
          Ainda não há lançamentos antes deste período. A comparação aparece assim que houver.
        </p>
      </section>
    );
  }

  const { current, previous, currentPeriod, previousPeriod, isPartial } = comparison;
  const rows = [
    { label: "Entradas", now: current.totalIncomeCents, before: previous.totalIncomeCents, moreIsGood: true },
    { label: "Saídas", now: current.totalExpenseCents, before: previous.totalExpenseCents, moreIsGood: false },
    { label: "Sobra", now: current.balanceCents, before: previous.balanceCents, moreIsGood: true },
  ];

  return (
    <section className="card">
      <h2 className="card-title">Comparado ao período anterior</h2>
      <p className="mt-1 text-sm text-muted first-letter:uppercase">
        {describe(currentPeriod, mode, isPartial)}, contra {describe(previousPeriod, mode, isPartial)}
      </p>
      <ul className="mt-3 divide-y divide-line">
        {rows.map(({ label, now, before, moreIsGood }) => {
          const difference = now - before;
          const percent = before > 0 && now >= 0 ? ` (${formatPercent(Math.abs(difference / before) * 100)})` : "";
          return (
            <li key={label} className="py-3">
              <div className="flex items-baseline justify-between gap-3">
                <span className="font-medium">{label}</span>
                <span className="font-semibold">{formatBRL(now)}</span>
              </div>
              <div className="mt-0.5 flex flex-wrap justify-between gap-x-3 text-sm">
                <span className="text-muted">Antes: {formatBRL(before)}</span>
                <span
                  className={cn(
                    "font-medium",
                    difference === 0 ? "text-muted" : difference > 0 === moreIsGood ? "text-inflow" : "text-outflow"
                  )}
                >
                  {difference === 0
                    ? "Igual"
                    : `${formatBRL(Math.abs(difference))} ${difference > 0 ? "a mais" : "a menos"}${percent}`}
                </span>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
