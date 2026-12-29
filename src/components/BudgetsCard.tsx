import Link from "next/link";
import type { Budget } from "@/lib/finance/insights";
import { cn, formatBRL } from "@/lib/utils";

interface Props {
  budgets: Budget[];
  /** Parte do mês que já passou, de 0 a 1: vira um traço em cada barra. */
  elapsed?: number | null;
}

export function BudgetsCard({ budgets, elapsed }: Props) {
  const limitCents = budgets.reduce((sum, b) => sum + b.limitCents, 0);
  const spentCents = budgets.reduce((sum, b) => sum + b.spentCents, 0);
  return (
    <section className="card">
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="card-title">Limites por categoria</h2>
        <Link href="/configuracoes" className="text-sm font-semibold text-brand underline-offset-4 hover:underline">
          Ajustar
        </Link>
      </div>

      {budgets.length === 0 ? (
        <p className="py-6 text-sm text-muted">
          Defina um limite mensal em Ajustes e acompanhe aqui quanto ainda cabe em cada categoria.
        </p>
      ) : (
        <>
          <p className="mt-1 text-sm text-muted">
            {formatBRL(spentCents)} de {formatBRL(limitCents)} no total.
            {elapsed && " O traço mostra em que ponto do mês estamos."}
          </p>
          <ul className="mt-4 space-y-4">
            {budgets.map(({ category, spentCents, limitCents, usage }) => {
              const left = limitCents - spentCents;
              return (
                <li key={category.id}>
                  <div className="flex justify-between gap-3 text-sm">
                    <span className="flex min-w-0 gap-1.5">
                      <span className="truncate font-medium">{category.name}</span>
                      <span className="shrink-0 text-muted">{formatBRL(spentCents)}</span>
                    </span>
                    <span className={cn("shrink-0", left < 0 ? "font-semibold text-outflow" : "text-muted")}>
                      {left < 0 ? `Passou ${formatBRL(-left)}` : left === 0 ? "No limite" : `Cabe ${formatBRL(left)}`}
                    </span>
                  </div>
                  <div
                    role="meter"
                    aria-label={`${category.name}: ${formatBRL(spentCents)} de ${formatBRL(limitCents)}`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.min(100, Math.round(usage * 100))}
                    className="relative mt-1.5 h-5 overflow-hidden rounded-md bg-line/60"
                  >
                    <div
                      className={cn(
                        "h-full",
                        usage > 1 ? "bg-outflow" : usage >= 0.8 ? "bg-pending-bright" : "bg-inflow"
                      )}
                      style={{ width: `${Math.min(100, usage * 100)}%` }}
                    />
                    {elapsed && (
                      <span className="absolute inset-y-0 w-0.5 -translate-x-full bg-ink ring-1 ring-white" style={{ left: `${elapsed * 100}%` }} />
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
