import Link from "next/link";
import { CategoryIcon } from "@/components/ui/CategoryIcon";
import { cn, formatBRL, formatDateBR } from "@/lib/utils";
import type { Category, Transaction } from "@/types/finance";

export function RecentTransactions({ transactions, categories }: { transactions: Transaction[]; categories: Category[] }) {
  const names = new Map(categories.map((c) => [c.id, c.name]));
  return (
    <section className="card min-w-0">
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="card-title">Últimos lançamentos</h2>
        <Link href="/lancamentos" className="text-sm font-semibold text-brand underline-offset-4 hover:underline">
          Ver todos
        </Link>
      </div>
      {transactions.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted">Nada lançado neste mês ainda.</p>
      ) : (
        <ul className="mt-2 divide-y divide-line">
          {transactions.map((t) => (
            <li key={t.id} className="flex items-center gap-3 py-2.5">
              <CategoryIcon categoryId={t.categoryId} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{t.title}</p>
                <p className="truncate text-sm text-muted">
                  {formatDateBR(t.dateISO).slice(0, 5)}, {t.groupExpenseRef?.groupName ?? names.get(t.categoryId) ?? "Sem categoria"}
                </p>
              </div>
              <p className={cn("shrink-0 font-semibold", t.type === "income" && "text-inflow")}>
                {t.type === "income" ? "+ " : "− "}
                {formatBRL(t.amountCents)}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
