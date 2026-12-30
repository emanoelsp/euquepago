import { Note, NoteLine, NoteTotal } from "@/components/ui/Note";
import type { PeriodMetrics } from "@/lib/finance/analytics";
import type { MonthlyAverage, Period, PeriodComparison, ReportMode } from "@/lib/finance/reports";
import { cn, formatBRL, formatDateBR, formatMonthLabel, formatPercent } from "@/lib/utils";

function describe({ startISO, endISO }: Period, mode: ReportMode, isPartial: boolean): string {
  if (mode === "custom") return `${formatDateBR(startISO)} a ${formatDateBR(endISO)}`;
  const name = mode === "monthly" ? formatMonthLabel(startISO.slice(0, 7)) : startISO.slice(0, 4);
  return isPartial ? `${name}, até ${formatDateBR(endISO).slice(0, 5)}` : name;
}

function Difference({ now, before, moreIsGood }: { now: number; before: number; moreIsGood: boolean }) {
  const difference = now - before;
  const percent = before > 0 && now >= 0 ? ` (${formatPercent(Math.abs(difference / before) * 100)})` : "";
  return (
    <span className={cn("font-medium", difference !== 0 && (difference > 0 === moreIsGood ? "text-inflow" : "text-outflow"))}>
      {difference === 0 ? "Igual a antes" : `${formatBRL(Math.abs(difference))} ${difference > 0 ? "a mais" : "a menos"} que antes${percent}`}
    </span>
  );
}

interface Props {
  metrics: PeriodMetrics;
  comparison: PeriodComparison | null;
  average: MonthlyAverage | null;
  mode: ReportMode;
}

/** A nota do período: cada linha já diz quanto mudou. */
export function ReportNote({ metrics, comparison, average, mode }: Props) {
  const { totalIncomeCents, totalExpenseCents, balanceCents, pendingIncomeCents, pendingExpenseCents } = metrics;
  const isShort = balanceCents < 0;
  return (
    <Note aria-labelledby="report-title">
      <h2 id="report-title" className="card-title">
        Entrou, saiu, sobrou
      </h2>
      <dl className="mt-3 flex flex-1 flex-col">
        <NoteLine
          label="Entradas"
          value={formatBRL(totalIncomeCents)}
          detail={comparison && <Difference now={comparison.current.totalIncomeCents} before={comparison.previous.totalIncomeCents} moreIsGood />}
        />
        <NoteLine
          label="Saídas"
          value={formatBRL(totalExpenseCents)}
          detail={comparison && <Difference now={comparison.current.totalExpenseCents} before={comparison.previous.totalExpenseCents} moreIsGood={false} />}
        />
        {pendingIncomeCents > 0 && <NoteLine label="A receber, fora da conta" value={formatBRL(pendingIncomeCents)} />}
        {pendingExpenseCents > 0 && <NoteLine label="Falta pagar, já na conta" value={formatBRL(pendingExpenseCents)} />}
        <NoteTotal label={isShort ? "Falta" : "Sobra"} value={formatBRL(Math.abs(balanceCents))} className={isShort ? "text-outflow" : undefined} />
      </dl>
      <p className="mt-3 text-pretty text-sm text-muted">
        {comparison
          ? `“Antes” é ${describe(comparison.previousPeriod, mode, comparison.isPartial)}.`
          : "A comparação aparece quando houver lançamentos antes deste período."}
        {average &&
          ` Na média dos meses encerrados${mode === "monthly" ? " antes deste" : ""}, saem ${formatBRL(average.expenseCents)} e ${
            average.balanceCents < 0 ? "faltam" : "sobram"
          } ${formatBRL(Math.abs(average.balanceCents))}.`}
      </p>
    </Note>
  );
}
