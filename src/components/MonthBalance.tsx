import { Note, NoteLine, NoteTotal } from "@/components/ui/Note";
import { dailyAllowance } from "@/lib/finance/insights";
import type { PeriodMetrics } from "@/lib/finance/analytics";
import { formatBRL, formatMonthLabel } from "@/lib/utils";

interface Props {
  metrics: PeriodMetrics;
  monthKey: string;
  todayISO: string;
}

/** A nota do mês: o que entrou, menos o que saiu, até a sobra. */
export function MonthBalance({ metrics, monthKey, todayISO }: Props) {
  const { totalIncomeCents, totalExpenseCents, paidExpenseCents, pendingExpenseCents, pendingIncomeCents, balanceCents } = metrics;
  const allowance = dailyAllowance(balanceCents, monthKey, todayISO);
  const isShort = balanceCents < 0;

  let explanation = "Já contando as contas que ainda não foram pagas.";
  const expectedCents = balanceCents + pendingIncomeCents;
  if (totalIncomeCents + totalExpenseCents === 0 && pendingIncomeCents === 0) explanation = "Nenhum lançamento neste mês. Comece pelas suas entradas.";
  else if (isShort && pendingIncomeCents > 0) {
    explanation = `Falta receber ${formatBRL(pendingIncomeCents)}. Quando entrar, ${
      expectedCents < 0 ? "ainda faltam" : "sobram"
    } ${formatBRL(Math.abs(expectedCents))}.`;
  } else if (isShort) explanation = "As saídas passaram das entradas. Veja em Eu que pago o que dá pra adiar ou cortar.";
  else if (allowance) {
    explanation =
      allowance.daysLeft === 1
        ? `Dá pra gastar até ${formatBRL(allowance.perDayCents)} hoje, último dia do mês.`
        : `Dá ${formatBRL(allowance.perDayCents)} por dia nos ${allowance.daysLeft} dias que restam, já contando as contas pendentes.`;
  }

  return (
    <Note aria-labelledby="balance-title">
      <h2 id="balance-title" className="display text-3xl first-letter:uppercase">
        {formatMonthLabel(monthKey).split(" ")[0]}
      </h2>
      <dl className="mt-3 flex flex-1 flex-col">
        <NoteLine label="Entradas" value={formatBRL(totalIncomeCents)} />
        <NoteLine label="Saídas pagas" value={`${paidExpenseCents > 0 ? "− " : ""}${formatBRL(paidExpenseCents)}`} />
        {pendingExpenseCents > 0 && <NoteLine label="Falta pagar" value={`− ${formatBRL(pendingExpenseCents)}`} />}
        <NoteTotal
          label={!isShort ? "Sobra" : pendingIncomeCents > 0 ? "Falta por enquanto" : "Falta"}
          value={formatBRL(Math.abs(balanceCents))}
          className={isShort ? "text-outflow" : undefined}
        />
      </dl>
      <p className="mt-3 max-w-[48ch] text-pretty text-sm text-muted">{explanation}</p>
    </Note>
  );
}
