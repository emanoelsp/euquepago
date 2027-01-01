import { Note, NoteLine, NoteTotal } from "@/components/ui/Note";
import { dailyAllowance } from "@/lib/finance/insights";
import type { MonthMetrics } from "@/lib/finance/analytics";
import { formatBRL, formatMonthLabel, shiftMonthKey } from "@/lib/utils";

interface Props {
  metrics: MonthMetrics;
  monthKey: string;
  todayISO: string;
}

/** A nota do mês: o que veio do anterior, mais o que entrou, menos o que saiu, até a sobra. */
export function MonthBalance({ metrics, monthKey, todayISO }: Props) {
  const { totalIncomeCents, totalExpenseCents, paidExpenseCents, pendingExpenseCents, balanceCents } = metrics;
  const { carriedCents, closingCents, openIncomeCents } = metrics;
  const allowance = dailyAllowance(closingCents, monthKey, todayISO);
  const isShort = closingCents < 0;

  let explanation = "Já contando as contas que ainda não foram pagas.";
  const expectedCents = closingCents + openIncomeCents;
  if (totalIncomeCents + totalExpenseCents === 0 && openIncomeCents === 0 && carriedCents === 0) explanation = "Nenhum lançamento neste mês. Comece pelas suas entradas.";
  else if (isShort && openIncomeCents > 0) {
    explanation = `Falta receber ${formatBRL(openIncomeCents)}. Quando entrar, ${
      expectedCents < 0 ? "ainda faltam" : "sobram"
    } ${formatBRL(Math.abs(expectedCents))}.`;
  } else if (isShort && balanceCents >= 0) explanation = "O que faltou nos meses anteriores ainda pesa neste.";
  else if (isShort) explanation = "As saídas passaram das entradas. Veja em Eu que pago o que dá pra adiar ou cortar.";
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
        <NoteLine
          label={`Saldo de ${formatMonthLabel(shiftMonthKey(monthKey, -1)).split(" ")[0].toLowerCase()}`}
          value={`${carriedCents < 0 ? "− " : ""}${formatBRL(Math.abs(carriedCents))}`}
          className={carriedCents < 0 ? "text-outflow" : undefined}
        />
        <NoteLine label="Entradas" value={formatBRL(totalIncomeCents)} />
        <NoteLine label="Saídas pagas" value={`${paidExpenseCents > 0 ? "− " : ""}${formatBRL(paidExpenseCents)}`} />
        {pendingExpenseCents > 0 && <NoteLine label="Falta pagar" value={`− ${formatBRL(pendingExpenseCents)}`} />}
        <NoteTotal
          label={!isShort ? "Sobra" : openIncomeCents > 0 ? "Falta por enquanto" : "Falta"}
          value={formatBRL(Math.abs(closingCents))}
          className={isShort ? "text-outflow" : undefined}
        />
      </dl>
      <p className="mt-3 max-w-[48ch] text-pretty text-sm text-muted">{explanation}</p>
    </Note>
  );
}
