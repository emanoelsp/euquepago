import { dailyAllowance } from "@/lib/finance/insights";
import type { PeriodMetrics } from "@/lib/finance/analytics";
import { formatBRL } from "@/lib/utils";

interface Props {
  metrics: PeriodMetrics;
  monthKey: string;
  todayISO: string;
}

/** Régua do mês: a barra inteira são as entradas, preenchida pelo que saiu, pelo que falta pagar e pela sobra. */
export function MonthBalance({ metrics, monthKey, todayISO }: Props) {
  const { totalIncomeCents, totalExpenseCents, paidExpenseCents, pendingExpenseCents, pendingIncomeCents, balanceCents } = metrics;
  const allowance = dailyAllowance(balanceCents, monthKey, todayISO);
  const scale = Math.max(totalIncomeCents, totalExpenseCents);
  const isShort = balanceCents < 0;

  const parts = [
    { label: "Pago", cents: paidExpenseCents, className: "bg-white/85" },
    { label: "Falta pagar", cents: pendingExpenseCents, className: "bg-pending-bright" },
    { label: "Sobra", cents: Math.max(0, balanceCents), className: "bg-inflow-bright" },
  ];

  let explanation = "Já contando as contas que ainda não foram pagas.";
  const expectedCents = balanceCents + pendingIncomeCents;
  if (scale === 0 && pendingIncomeCents === 0) explanation = "Nenhum lançamento neste mês. Comece pelas suas entradas.";
  else if (isShort && pendingIncomeCents > 0) {
    explanation = `Falta receber ${formatBRL(pendingIncomeCents)}. Quando entrar, ${
      expectedCents < 0 ? "ainda faltam" : "sobram"
    } ${formatBRL(Math.abs(expectedCents))}.`;
  } else if (isShort) explanation = "As saídas passaram das entradas. Veja abaixo o que dá para adiar ou cortar.";
  else if (allowance) {
    explanation =
      allowance.daysLeft === 1
        ? `Dá para gastar até ${formatBRL(allowance.perDayCents)} hoje, último dia do mês.`
        : `Dá ${formatBRL(allowance.perDayCents)} por dia nos ${allowance.daysLeft} dias que restam, já contando as contas pendentes.`;
  }

  return (
    <section aria-labelledby="balance-title" className="rounded-2xl bg-ink p-5 text-white sm:p-7">
      <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
        <div>
          <h2 id="balance-title" className="font-medium text-white/80">
            {!isShort ? "Sobra no mês" : pendingIncomeCents > 0 ? "Falta por enquanto" : "Falta no mês"}
          </h2>
          <p className="display mt-2 text-6xl text-paper sm:text-8xl">{formatBRL(Math.abs(balanceCents))}</p>
          <p className="mt-3 max-w-[48ch] text-pretty text-sm text-white/80">{explanation}</p>
        </div>
        <dl className="grid shrink-0 grid-cols-2 gap-6 text-sm sm:gap-10">
          <Total
            label="Entradas"
            cents={totalIncomeCents}
            detail={
              pendingIncomeCents > 0
                ? `${formatBRL(pendingIncomeCents)} a receber`
                : `${formatBRL(metrics.fixedIncomeCents)} fixas`
            }
          />
          <Total
            label="Saídas"
            cents={totalExpenseCents}
            detail={`${formatBRL(metrics.fixedExpenseCents)} fixas`}
          />
        </dl>
      </div>

      {scale > 0 && (
        <>
          <div className="mt-6 flex h-6 gap-0.5 overflow-hidden rounded-md bg-white/10" aria-hidden="true">
            {parts.map((part) => (
              <div key={part.label} className={part.className} style={{ width: `${(part.cents / scale) * 100}%` }} />
            ))}
          </div>
          <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-1.5 text-sm">
            {parts.map((part) => (
              <li key={part.label} className="flex items-center gap-2">
                <span className={`h-2.5 w-2.5 rounded-sm ${part.className}`} aria-hidden="true" />
                <span className="text-white/80">{part.label}</span>
                <span className="font-semibold">{formatBRL(part.cents)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

function Total({ label, cents, detail }: { label: string; cents: number; detail: string }) {
  return (
    <div>
      <dt className="text-white/80">{label}</dt>
      <dd className="display mt-1 text-3xl">{formatBRL(cents)}</dd>
      <dd className="mt-0.5 text-white/70">{detail}</dd>
    </div>
  );
}
