import { dailyAllowance } from "@/lib/finance/insights";
import type { PeriodMetrics } from "@/lib/finance/analytics";
import { cn, formatBRL, formatMonthLabel } from "@/lib/utils";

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
  const balance = formatBRL(Math.abs(balanceCents));

  let explanation = "Já contando as contas que ainda não foram pagas.";
  const expectedCents = balanceCents + pendingIncomeCents;
  if (totalIncomeCents + totalExpenseCents === 0 && pendingIncomeCents === 0) explanation = "Nenhum lançamento neste mês. Comece pelas suas entradas.";
  else if (isShort && pendingIncomeCents > 0) {
    explanation = `Falta receber ${formatBRL(pendingIncomeCents)}. Quando entrar, ${
      expectedCents < 0 ? "ainda faltam" : "sobram"
    } ${formatBRL(Math.abs(expectedCents))}.`;
  } else if (isShort) explanation = "As saídas passaram das entradas. Veja em Eu que pago o que dá para adiar ou cortar.";
  else if (allowance) {
    explanation =
      allowance.daysLeft === 1
        ? `Dá para gastar até ${formatBRL(allowance.perDayCents)} hoje, último dia do mês.`
        : `Dá ${formatBRL(allowance.perDayCents)} por dia nos ${allowance.daysLeft} dias que restam, já contando as contas pendentes.`;
  }

  return (
    <section aria-labelledby="balance-title" className="note-shadow flex flex-col">
      <div className="receipt flex flex-1 flex-col bg-white px-5 pb-8 pt-5 sm:px-7 sm:pb-10 sm:pt-7">
        <h2 id="balance-title" className="display text-3xl first-letter:uppercase">
          {formatMonthLabel(monthKey).split(" ")[0]}
        </h2>
        <dl className="mt-3 flex flex-1 flex-col">
          <Line label="Entradas" value={formatBRL(totalIncomeCents)} />
          <Line label="Saídas pagas" value={`${paidExpenseCents > 0 ? "− " : ""}${formatBRL(paidExpenseCents)}`} />
          {pendingExpenseCents > 0 && <Line label="Falta pagar" value={`− ${formatBRL(pendingExpenseCents)}`} />}
          <div className="mt-auto pt-3">
            <dt className="border-t-2 border-dashed border-ink/40 pt-3 font-semibold">{!isShort ? "Sobra" : pendingIncomeCents > 0 ? "Falta por enquanto" : "Falta"}</dt>
            <dd
              key={balance}
              className={cn(
                "receipt-total display mt-1 text-5xl",
                balance.length <= 12 && "min-[360px]:text-6xl",
                isShort && "text-outflow"
              )}
            >
              {balance}
            </dd>
          </div>
        </dl>
        <p className="mt-3 max-w-[48ch] text-pretty text-sm text-muted">{explanation}</p>
      </div>
    </section>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4 py-1">
      <dt>{label}</dt>
      <dd className="font-semibold">{value}</dd>
    </div>
  );
}
