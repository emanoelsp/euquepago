import { paymentState, type PaymentState } from "@/lib/finance/paymentState";
import { formatContact, isPhone, normalizeContact } from "@/lib/contact";
import { buildPixCode } from "@/lib/finance/pix";
import { APP_NAME } from "@/lib/brand";
import { formatBRL, parseBRLInputToCents } from "@/lib/utils";
import type {
  GroupExpense,
  GroupExpenseShare,
  GroupMember,
  GroupPayment,
  SettlementTransfer,
  SplitGroup,
  Transaction,
} from "@/types/finance";

export function splitEquallyCents(totalCents: number, memberIds: string[]): GroupExpenseShare[] {
  if (memberIds.length === 0) return [];
  const base = Math.floor(totalCents / memberIds.length);
  let remainder = totalCents - base * memberIds.length;

  return memberIds.map((memberId) => {
    const extra = remainder > 0 ? 1 : 0;
    remainder -= extra;
    return { memberId, amountCents: base + extra };
  });
}

/** "Ana, bia@email.com, Caio 11 98888-7777" vira participantes; com contato, a pessoa recebe o convite. */
export function membersFromNames(text: string): GroupMember[] {
  const entries = text.split(",").map((entry) => entry.trim().slice(0, 120));
  const unique = entries.filter((entry, i) => entry && entries.findIndex((e) => e.toLowerCase() === entry.toLowerCase()) === i);
  return unique.map((entry, i) => {
    const id = `mem_${i + 1}`;
    const [, name = "", rest = ""] = entry.match(/^(.*?)\s*(\S+@\S+|\+?[\d(][\d\s().-]{7,})$/) ?? [];
    const contact = normalizeContact(rest);
    return contact ? { id, name: name || (isPhone(contact) ? formatContact(contact) : contact.split("@")[0]), contact } : { id, name: entry };
  });
}

/** Quanto cabe a cada um. Em partes iguais, só entre quem não ficou de fora; no valor exato, só quem tem valor escrito. */
export function expenseShares(
  members: Pick<GroupMember, "id">[],
  amountCents: number,
  split: { mode: GroupExpense["splitMode"]; excludedIds: string[]; exactTexts: Record<string, string> }
): GroupExpense["shares"] {
  if (split.mode === "equal") {
    return splitEquallyCents(amountCents, members.filter((m) => !split.excludedIds.includes(m.id)).map((m) => m.id));
  }
  return members
    .map((m) => ({ memberId: m.id, amountCents: parseBRLInputToCents(split.exactTexts[m.id] ?? "") }))
    .filter((s) => s.amountCents > 0);
}

/** O que impede de rachar, ou `null` se as partes fecham a conta. */
export function sharesProblem(shares: GroupExpense["shares"], amountCents: number): string | null {
  if (shares.length === 0) return "Diga quem divide a conta.";
  const leftCents = amountCents - shares.reduce((sum, s) => sum + s.amountCents, 0);
  if (leftCents === 0) return null;
  return leftCents > 0 ? `Faltam ${formatBRL(leftCents)} pra fechar a conta.` : `As partes passaram ${formatBRL(-leftCents)} do total.`;
}

/** Id da saída que guarda a parte da pessoa em um gasto: excluir o gasto acha a saída por aqui. */
export const ownShareId = (expenseId: string) => `tx_${expenseId}`;

/** Quanto da parte da pessoa no grupo ainda não está nas saídas dela. */
export function unlaunchedShareCents(group: SplitGroup, transactions: Transaction[]): number {
  const me = group.members.find((m) => m.isCurrentUser);
  if (!me) return 0;
  const consumed = computeGroupSettlement(group.members, group.expenses).consumedByMember[me.id];
  const launched = transactions
    .filter((t) => t.type === "expense" && t.groupExpenseRef?.groupId === group.id)
    .reduce((sum, t) => sum + t.amountCents, 0);
  return Math.max(0, consumed - launched);
}

export interface GroupSettlementSummary {
  totalSpentCents: number;
  paidByMember: Record<string, number>;
  consumedByMember: Record<string, number>;
  netBalances: Record<string, number>; // > 0 recebe, < 0 deve
  transfers: SettlementTransfer[];
}

export function computeGroupSettlement(
  members: GroupMember[],
  expenses: GroupExpense[],
  payments: GroupPayment[] = []
): GroupSettlementSummary {
  const paidByMember: Record<string, number> = {};
  const consumedByMember: Record<string, number> = {};
  const netBalances: Record<string, number> = {};

  for (const m of members) {
    paidByMember[m.id] = 0;
    consumedByMember[m.id] = 0;
    netBalances[m.id] = 0;
  }

  let totalSpentCents = 0;

  for (const exp of expenses) {
    totalSpentCents += exp.amountCents;
    paidByMember[exp.paidByMemberId] = (paidByMember[exp.paidByMemberId] ?? 0) + exp.amountCents;
    netBalances[exp.paidByMemberId] = (netBalances[exp.paidByMemberId] ?? 0) + exp.amountCents;

    for (const share of exp.shares) {
      consumedByMember[share.memberId] = (consumedByMember[share.memberId] ?? 0) + share.amountCents;
      netBalances[share.memberId] = (netBalances[share.memberId] ?? 0) - share.amountCents;
    }
  }

  for (const p of payments) {
    if (p.status === "pending") continue;
    netBalances[p.fromMemberId] = (netBalances[p.fromMemberId] ?? 0) + p.amountCents;
    netBalances[p.toMemberId] = (netBalances[p.toMemberId] ?? 0) - p.amountCents;
  }

  // Algoritmo guloso Min-Cash-Flow (reduz para no maximo N - 1 transferencias)
  const debtors: { id: string; amount: number }[] = [];
  const creditors: { id: string; amount: number }[] = [];

  for (const [id, net] of Object.entries(netBalances)) {
    if (net < 0) debtors.push({ id, amount: -net });
    else if (net > 0) creditors.push({ id, amount: net });
  }

  debtors.sort((a, b) => b.amount - a.amount);
  creditors.sort((a, b) => b.amount - a.amount);

  const transfers: SettlementTransfer[] = [];
  let i = 0;
  let j = 0;

  while (i < debtors.length && j < creditors.length) {
    const settled = Math.min(debtors[i].amount, creditors[j].amount);
    if (settled > 0) {
      transfers.push({
        fromMemberId: debtors[i].id,
        toMemberId: creditors[j].id,
        amountCents: settled,
      });
    }
    debtors[i].amount -= settled;
    creditors[j].amount -= settled;
    if (debtors[i].amount === 0) i++;
    if (creditors[j].amount === 0) j++;
  }

  return {
    totalSpentCents,
    paidByMember,
    consumedByMember,
    netBalances,
    transfers,
  };
}

export type GroupActivityItem = { id: string; dateISO: string; amountCents: number } & (
  | { kind: "expense"; title: string; payerId: string; /** > 0 a pessoa recebe, < 0 ela deve. */ myEffectCents: number }
  | { kind: "payment"; fromId: string; toId: string; state: PaymentState }
);

/** Gastos e pagamentos do mais novo para o mais antigo, separados por mês. */
export function groupActivity(group: SplitGroup): { monthKey: string; items: GroupActivityItem[] }[] {
  const me = group.members.find((m) => m.isCurrentUser)?.id;
  const items: GroupActivityItem[] = [
    ...group.expenses.map((e) => ({
      kind: "expense" as const,
      id: e.id,
      dateISO: e.dateISO,
      amountCents: e.amountCents,
      title: e.title,
      payerId: e.paidByMemberId,
      myEffectCents:
        (e.paidByMemberId === me ? e.amountCents : 0) - (e.shares.find((s) => s.memberId === me)?.amountCents ?? 0),
    })),
    ...(group.payments ?? []).map((p) => ({
      kind: "payment" as const,
      id: p.id,
      dateISO: p.dateISO,
      amountCents: p.amountCents,
      fromId: p.fromMemberId,
      toId: p.toMemberId,
      state: paymentState(p),
    })),
  ].sort((a, b) => b.dateISO.localeCompare(a.dateISO));

  const months = new Map<string, GroupActivityItem[]>();
  for (const item of items) {
    const key = item.dateISO.slice(0, 7);
    months.set(key, [...(months.get(key) ?? []), item]);
  }
  return [...months].map(([monthKey, monthItems]) => ({ monthKey, items: monthItems }));
}

/** Quanto a pessoa deve e tem a receber, somando todos os grupos. */
export function computeMyPosition(groups: SplitGroup[]): { oweCents: number; receiveCents: number } {
  let oweCents = 0;
  let receiveCents = 0;
  for (const group of groups) {
    const me = group.members.find((m) => m.isCurrentUser);
    if (!me) continue;
    const net = computeGroupSettlement(group.members, group.expenses, group.payments).netBalances[me.id];
    if (net > 0) receiveCents += net;
    else oweCents -= net;
  }
  return { oweCents, receiveCents };
}

/** Na tela a própria pessoa é "Você"; numa mensagem, quem lê entenderia que é ele mesmo. */
/**
 * Nome e Pix para a janela de cobrança. O que vem de outro grupo é só sugestão: `isConfirmed` diz se a pessoa já
 * escolheu para este grupo. Pix vazio também é escolha; `undefined` é não ter respondido.
 */
export function shareProfile(group: SplitGroup, groups: SplitGroup[], displayName = "") {
  const me = group.members.find((m) => m.isCurrentUser);
  const others = groups.flatMap((g) => g.members.filter((m) => m.isCurrentUser));
  return {
    shareName: me?.shareName || displayName || others.find((m) => m.shareName)?.shareName || "",
    pixKey: me?.pixKey ?? others.find((m) => m.pixKey)?.pixKey ?? "",
    isConfirmed: !me || (Boolean(me.shareName) && me.pixKey !== undefined),
  };
}

export const buildInviteMessage = (groupName: string, inviterName: string, link: string) =>
  `${inviterName} chamou você pro racha *${groupName}*.\nEntre por aqui e veja a sua parte:\n${link}\n\n_O link vale por 7 dias._`;

const nameForOthers = (member?: GroupMember) => member?.shareName ?? member?.name ?? "Participante";

const signature = `_Conta feita no app ${APP_NAME}_`;

export function buildGroupSummary(group: SplitGroup, summary: GroupSettlementSummary): string {
  const members = new Map(group.members.map((m) => [m.id, m]));
  const lines = [`*Hora de rachar: ${group.name}*`, `Total do grupo: *${formatBRL(summary.totalSpentCents)}*`, ""];

  if (group.expenses.length > 0) {
    lines.push("*Gastos lançados:*");
    for (const exp of group.expenses) {
      lines.push(`• ${exp.title}: ${formatBRL(exp.amountCents)} (pago por ${nameForOthers(members.get(exp.paidByMemberId))})`);
    }
    lines.push("");
  }

  lines.push("*Quem deve pra quem:*");
  if (summary.transfers.length === 0) lines.push("Tudo acertado. Pode marcar a próxima!");
  for (const t of summary.transfers) {
    const to = members.get(t.toMemberId);
    const pix = to?.pixKey ? ` | Pix: ${to.pixKey}` : "";
    lines.push(
      `➡️ *${nameForOthers(members.get(t.fromMemberId))}* paga *${formatBRL(t.amountCents)}* pra *${nameForOthers(to)}*${pix}`
    );
  }

  return [...lines, "", signature].join("\n");
}

/** Mensagem para uma pessoa só, com o que ela paga e para onde. */
export function buildChargeMessage(group: SplitGroup, transfer: SettlementTransfer): string {
  const from = group.members.find((m) => m.id === transfer.fromMemberId);
  const to = group.members.find((m) => m.id === transfer.toMemberId);
  const code = to?.pixKey && buildPixCode({ pixKey: to.pixKey, receiverName: nameForOthers(to), amountCents: transfer.amountCents });
  return [
    `Oi, ${nameForOthers(from)}! Fechei a conta de *${group.name}*.`,
    `Você paga *${formatBRL(transfer.amountCents)}* pra *${nameForOthers(to)}*.`,
    ...(to?.pixKey ? [`Pix: ${to.pixKey}`] : []),
    ...(code ? ["", "Pix copia e cola, já com o valor:", code] : []),
    "",
    signature,
  ].join("\n");
}
