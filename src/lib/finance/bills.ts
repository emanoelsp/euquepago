import { listBills } from "@/lib/finance/insights";
import type { Card, Transaction } from "@/types/finance";

/** Uma linha para pagar ou receber: uma conta, ou a fatura inteira de um cartão. */
export interface Bill {
  id: string;
  title: string;
  type: Transaction["type"];
  amountCents: number;
  dateISO: string;
  status: Transaction["status"];
  transactions: Transaction[];
  isInvoice: boolean;
}

function toBills(transactions: Transaction[], cards: Card[]): Bill[] {
  const names = new Map(cards.map((c) => [c.id, c.name]));
  const byBill = new Map<string, Transaction[]>();
  for (const tx of transactions) {
    const key = tx.cardId ? `${tx.cardId}:${tx.competenceMonth}` : tx.id;
    byBill.set(key, [...(byBill.get(key) ?? []), tx]);
  }
  return [...byBill].map(([id, items]) => {
    const [first] = items;
    const pending = items.filter((t) => t.status === "pending");
    return {
      id,
      title: first.cardId ? `Fatura ${names.get(first.cardId) ?? "do cartão"}` : first.title,
      type: first.type,
      // Fatura paga em parte: o que falta.
      amountCents: (pending.length > 0 ? pending : items).reduce((sum, t) => sum + t.amountCents, 0),
      dateISO: first.dateISO,
      status: pending.length > 0 ? "pending" : "paid",
      transactions: items,
      isInvoice: first.cardId !== undefined,
    };
  });
}

/** Contas do mês, pendentes primeiro, com as compras do cartão somadas na fatura. */
export function monthBills(transactions: Transaction[], cards: Card[], monthKey: string, todayISO: string): Bill[] {
  return toBills(listBills(transactions, monthKey, todayISO), cards).sort((a, b) =>
    a.status === b.status ? a.dateISO.localeCompare(b.dateISO) : a.status === "pending" ? -1 : 1
  );
}

/** Tudo que está em aberto, de qualquer mês, para casar com o extrato. */
export const unpaidBills = (transactions: Transaction[], cards: Card[]) =>
  toBills(transactions.filter((t) => t.status === "pending"), cards);

/** O que pagar agora: atrasadas e as que vencem nos próximos dias, mesmo virando o mês. */
export function dueSoon(transactions: Transaction[], cards: Card[], todayISO: string, days = 7): Bill[] {
  const limit = new Date(Date.parse(todayISO) + days * 86_400_000).toISOString().slice(0, 10);
  const due = transactions.filter((t) => t.type === "expense" && t.status === "pending" && t.dateISO <= limit);
  return toBills(due, cards).sort((a, b) => a.dateISO.localeCompare(b.dateISO));
}
