import { withDay } from "@/lib/finance/recurrence";
import { splitEquallyCents } from "@/lib/finance/splitwise";
import { generateId, shiftMonthKey } from "@/lib/utils";
import type { Card, Transaction } from "@/types/finance";

export const MAX_INSTALLMENTS = 24;

/** Vencimento da fatura em que a compra cai. No dia do fechamento, ela já vai para a próxima. */
export function invoiceDueISO(card: Pick<Card, "closingDay" | "dueDay">, purchaseDateISO: string): string {
  const purchaseMonth = purchaseDateISO.slice(0, 7);
  const isClosed = purchaseDateISO >= withDay(`${purchaseMonth}-01`, card.closingDay);
  const closingMonth = isClosed ? shiftMonthKey(purchaseMonth, 1) : purchaseMonth;
  const dueMonth = card.dueDay > card.closingDay ? closingMonth : shiftMonthKey(closingMonth, 1);
  return withDay(`${dueMonth}-01`, card.dueDay);
}

export interface CardPurchaseInput {
  card: Card;
  title: string;
  /** O total da compra, não o da parcela. */
  amountCents: number;
  categoryId: string;
  purchaseDateISO: string;
  installments: number;
}

/** Uma saída por parcela, cada uma no mês em que a fatura dela vence: é quando o dinheiro sai. */
export function buildCardPurchase(input: CardPurchaseInput): Transaction[] {
  const { card, purchaseDateISO, installments } = input;
  const id = generateId("tx");
  const firstDue = invoiceDueISO(card, purchaseDateISO);
  const parts = splitEquallyCents(input.amountCents, Array.from({ length: installments }, (_, i) => String(i)));
  return parts.map(({ amountCents }, i) => {
    const dateISO = withDay(`${shiftMonthKey(firstDue.slice(0, 7), i)}-01`, card.dueDay);
    return {
      id: installments > 1 ? `${id}_${i + 1}` : id,
      type: "expense",
      nature: "variable",
      title: input.title,
      amountCents,
      dateISO,
      competenceMonth: dateISO.slice(0, 7),
      status: "pending",
      categoryId: input.categoryId,
      cardId: card.id,
      purchaseDateISO,
      ...(installments > 1 && { recurrenceId: `compra_${id}`, installmentIndex: i + 1, totalInstallments: installments }),
      createdAtISO: new Date().toISOString(),
    };
  });
}
