"use client";

import { HandCoins, Receipt, Trash2 } from "lucide-react";
import { useFinance } from "@/context/FinanceContext";
import { canConfirm } from "@/lib/finance/settlement";
import { groupActivity, type GroupActivityItem } from "@/lib/finance/splitwise";
import { formatBRL, formatMonthLabel } from "@/lib/utils";
import type { SplitGroup } from "@/types/finance";

/** Gastos e pagamentos por mês. À direita, sempre o efeito de cada um no bolso da própria pessoa. */
const PAYMENT_LABEL = {
  unpaid: "Pagamento",
  review: "Pagamento pendente",
  checked: "Pagamento conferido, falta confirmar",
  paid: "Pagamento",
};

export function GroupActivity({ group }: { group: SplitGroup }) {
  const { user, removeGroupExpense, removeGroupPayment } = useFinance();
  const isOwner = !group.ownerUid || group.ownerUid === user?.uid;

  /** O mesmo que as rules aceitam: gasto, quem lançou ou o dono; pagamento, também quem recebe. */
  const canDelete = (item: GroupActivityItem) => {
    if (item.kind === "expense") {
      return !group.plan && (isOwner || group.expenses.find((e) => e.id === item.id)?.byUid === user?.uid);
    }
    const payment = group.payments?.find((p) => p.id === item.id);
    if (!payment) return false;
    return canConfirm(group, payment) || (!payment.contested && (isOwner || payment.byUid === user?.uid));
  };
  const months = groupActivity(group);
  const names = new Map(group.members.map((m) => [m.id, m.name]));

  if (months.length === 0) {
    return (
      <div className="card py-12 text-center">
        <Receipt className="mx-auto h-8 w-8 text-brand" aria-hidden="true" />
        <p className="mt-3 font-semibold">Nenhum gasto ainda</p>
        <p className="mx-auto mt-1 max-w-[36ch] text-pretty text-sm text-muted">
          Toque em Novo gasto e o app já diz quanto cada um deve.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {months.map(({ monthKey, items }) => (
        <section key={monthKey} className="card py-3">
          <h2 className="py-2 font-semibold first-letter:uppercase">{formatMonthLabel(monthKey)}</h2>
          <ul className="divide-y divide-line">
            {items.map((item) => {
              const isPayment = item.kind === "payment";
              const title = isPayment ? `${names.get(item.fromId)} pagou ${names.get(item.toId)}` : item.title;
              return (
                <li key={item.id} className="flex items-center gap-2 py-2 min-[360px]:gap-3">
                  <time dateTime={item.dateISO} className="w-9 shrink-0 text-center">
                    <span className="display block text-xl">{item.dateISO.slice(8)}</span>
                    <span className="text-xs text-muted">{formatMonthLabel(monthKey).slice(0, 3).toLowerCase()}</span>
                  </time>
                  <span
                    aria-hidden="true"
                    className={`hidden h-10 w-10 shrink-0 items-center justify-center rounded-full sm:flex ${
                      isPayment ? "bg-inflow-tint text-inflow" : "bg-surface"
                    }`}
                  >
                    {isPayment ? <HandCoins className="h-5 w-5" /> : <Receipt className="h-5 w-5" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="break-words font-medium leading-snug">{title}</p>
                    <p className="text-sm text-muted">
                      {isPayment
                        ? PAYMENT_LABEL[item.state]
                        : `${names.get(item.payerId) ?? "Alguém"} pagou ${formatBRL(item.amountCents)}`}
                    </p>
                  </div>
                  <p className="shrink-0 text-right">
                    {isPayment ? (
                      <span className="font-semibold">{formatBRL(item.amountCents)}</span>
                    ) : item.myEffectCents === 0 ? (
                      <span className="text-sm text-muted">Nada a acertar</span>
                    ) : (
                      <>
                        <span className="block text-xs text-muted">{item.myEffectCents > 0 ? "Você recebe" : "Você deve"}</span>
                        <span className={`font-semibold ${item.myEffectCents > 0 ? "text-inflow" : "text-outflow"}`}>
                          {formatBRL(Math.abs(item.myEffectCents))}
                        </span>
                      </>
                    )}
                  </p>
                  {canDelete(item) && (
                    <button
                      onClick={() => (isPayment ? removeGroupPayment(group.id, item.id) : removeGroupExpense(group.id, item.id))}
                      aria-label={`Excluir ${title}`}
                      className="btn-icon -mr-2"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
