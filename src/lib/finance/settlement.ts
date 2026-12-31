import { paymentState } from "@/lib/finance/paymentState";
import { computeGroupSettlement } from "@/lib/finance/splitwise";
import { formatBRL } from "@/lib/utils";
import type { GroupPayment, PaymentReading, SettlementTransfer, SplitGroup } from "@/types/finance";

export interface TransferStatus {
  /** Id do plano; ausente com o racha aberto, quando a conta ainda pode mudar. */
  id?: string;
  transfer: SettlementTransfer;
  payment?: GroupPayment;
}

const isSameTransfer = (a: SettlementTransfer, b: SettlementTransfer) =>
  a.fromMemberId === b.fromMemberId && a.toMemberId === b.toMemberId && a.amountCents === b.amountCents;

/** Quem paga quem: o plano congelado, se o racha fechou; senão, a conta do momento. */
export function groupTransfers(group: SplitGroup): TransferStatus[] {
  if (!group.plan) {
    return computeGroupSettlement(group.members, group.expenses, group.payments).transfers.map((transfer) => ({ transfer }));
  }
  const payments = new Map(group.payments?.map((p) => [p.id, p]));
  return Object.entries(group.plan)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([id, transfer]) => {
      const payment = payments.get(id);
      return { id, transfer, payment: payment && isSameTransfer(payment, transfer) ? payment : undefined };
    });
}

export function buildPlan(group: SplitGroup, newId: () => string): Record<string, SettlementTransfer> {
  const prefix = newId();
  const { transfers } = computeGroupSettlement(group.members, group.expenses, group.payments);
  return Object.fromEntries(transfers.map((t, i) => [`${prefix}_${String(i + 1).padStart(3, "0")}`, t]));
}

/** Quem recebe confirma. Se ele não usa o app neste grupo, qualquer participante marca por ele. */
export function canConfirm(group: SplitGroup, transfer: SettlementTransfer): boolean {
  const receiver = group.members.find((m) => m.id === transfer.toMemberId);
  return Boolean(receiver?.isCurrentUser) || !receiver?.hasAccess;
}

const MIN_CONFIDENCE = 0.6;
const words = (text: string) =>
  text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
const pixId = (key: string) => (key.includes("@") ? key.trim().toLowerCase() : key.replace(/[^a-z0-9]/gi, "").toLowerCase());

/** O que não bate no comprovante; vazio = o comprovante bate com o pagamento. */
export function paymentReceiptProblems(
  reading: PaymentReading,
  transfer: SettlementTransfer,
  group: SplitGroup,
  todayISO: string
): string[] {
  if (!reading.isPayment || reading.confidence < MIN_CONFIDENCE) {
    return ["A imagem não parece um comprovante de pagamento legível."];
  }
  const problems: string[] = [];
  if (!reading.isCompleted) problems.push("O pagamento aparece como agendado ou não concluído.");
  if (reading.amountCents !== transfer.amountCents) {
    problems.push(
      reading.amountCents > 0
        ? `O comprovante é de ${formatBRL(reading.amountCents)}, e o valor é ${formatBRL(transfer.amountCents)}.`
        : "Não deu pra ler o valor."
    );
  }

  const firstExpense = group.expenses.map((e) => e.dateISO).sort()[0] ?? group.createdAtISO.slice(0, 10);
  if (!reading.dateISO) problems.push("Não deu pra ler a data.");
  else if (reading.dateISO > todayISO || reading.dateISO < firstExpense) problems.push("A data não é do período deste racha.");

  const receiver = group.members.find((m) => m.id === transfer.toMemberId);
  const firstNames = [receiver?.shareName, receiver?.name === "Você" ? undefined : receiver?.name]
    .map((name) => words(name ?? "")[0])
    .filter(Boolean);
  const samePix = Boolean(receiver?.pixKey && reading.recipientKey) && pixId(receiver!.pixKey!) === pixId(reading.recipientKey);
  if (!samePix && !words(reading.recipientName).some((word) => firstNames.includes(word))) {
    problems.push("O nome de quem recebeu não bate.");
  }

  if (!reading.transactionId) problems.push("Não deu pra ler o código da transação.");
  else if (
    group.payments?.some(
      (p) => p.transactionId === reading.transactionId &&
        (p.fromMemberId !== transfer.fromMemberId || p.toMemberId !== transfer.toMemberId || p.status !== "pending")
    )
  ) {
    problems.push("Este comprovante já foi usado neste grupo.");
  }
  return problems;
}

/** O que mudou nos grupos por ação de outra pessoa, para avisar quem está com o app aberto. */
export function groupNews(previous: SplitGroup[], next: SplitGroup[], uid: string): string | null {
  const before = new Map(previous.map((g) => [g.id, g]));
  for (const group of next) {
    const nameOf = (id: string) => group.members.find((m) => m.id === id)?.name ?? "Alguém";
    const old = before.get(group.id);
    if (!old) {
      if (group.isInvite) return `${nameOf(group.ownerMemberId ?? "")} chamou você pro grupo ${group.name}. Veja nos avisos.`;
      continue;
    }
    if (group.isInvite) continue;
    if (!old.plan && group.plan && group.ownerUid !== uid) return `O racha ${group.name} foi fechado. Veja o que falta acertar.`;
    const expense = group.expenses.find((e) => e.byUid && e.byUid !== uid && !old.expenses.some((o) => o.id === e.id));
    if (expense) {
      const isMine = group.members.some((m) => m.isCurrentUser && m.id === expense.paidByMemberId);
      return `Novo gasto em ${group.name}: ${expense.title}, ${formatBRL(expense.amountCents)}${isMine ? ", que você pagou. Entrou nas suas saídas" : ""}.`;
    }
    const payment = group.payments?.find(
      (p) => p.byUid && p.byUid !== uid && paymentState(old.payments?.find((o) => o.id === p.id)) !== paymentState(p)
    );
    if (payment) {
      const who = `${nameOf(payment.fromMemberId)} pra ${nameOf(payment.toMemberId)}, ${formatBRL(payment.amountCents)}`;
      const state = paymentState(payment);
      if (state === "paid") return `Pagamento confirmado: ${who}.`;
      return state === "checked" ? `Comprovante conferido, falta confirmar: ${who}.` : `Pagamento pendente: ${who}.`;
    }
  }
  return null;
}
