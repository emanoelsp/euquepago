import { paymentState } from "@/lib/finance/paymentState";
import type { Category, GroupExpense, SplitGroup, Transaction, TransactionType } from "@/types/finance";

const FALLBACK_CATEGORY: Record<TransactionType, string> = { expense: "cat_outros", income: "cat_extras" };
const MAX_CENTS = 1_000_000_000_000;

/** O id sai do gasto ou do pagamento: dois aparelhos da mesma pessoa gravam o mesmo lançamento, nunca dois. */
export const groupTransactionId = (sourceId: string) => `tx_${sourceId}`;

const SOURCE_ID = /^(gexp|pay|plan)_[\w-]{1,180}$/;

const isLedgerId = (id: string) => id.startsWith("tx_") && SOURCE_ID.test(id.slice(3));

/** O grupo manda no valor e na data: enquanto ele existir, o lançamento não se edita nem se exclui por fora. */
export const isManagedByGroup = (tx: Transaction, groups: SplitGroup[]) =>
  isLedgerId(tx.id) && groups.some((g) => g.id === tx.groupExpenseRef?.groupId);

// Outra pessoa do grupo escreve isto. O que não serve de id ou de valor fica de fora: uma linha recusada derrubaria a gravação.
const isUsable = (id: string, amountCents: number) => SOURCE_ID.test(id) && amountCents > 0 && amountCents <= MAX_CENTS;

function entry(
  group: SplitGroup,
  source: { id: string; amountCents: number; dateISO: string },
  type: TransactionType,
  title: string,
  categories: Category[]
): Transaction {
  const options = categories.filter((c) => c.type === type || c.type === "both");
  const categoryId = (options.find((c) => c.id === FALLBACK_CATEGORY[type]) ?? options[0])?.id ?? "cat_outros";
  return {
    id: groupTransactionId(source.id),
    type,
    nature: "variable",
    title: title.trim().slice(0, 300) || "Gasto do grupo",
    amountCents: source.amountCents,
    dateISO: source.dateISO,
    competenceMonth: source.dateISO.slice(0, 7),
    status: "paid",
    categoryId,
    groupExpenseRef: { groupId: group.id, groupName: group.name.trim().slice(0, 200) || "Grupo" },
    createdAtISO: new Date().toISOString(),
  };
}

/** Quem pagou a conta tira o valor inteiro do bolso, não só a parte dele. */
export const expenseTransaction = (group: SplitGroup, expense: GroupExpense, categories: Category[]) =>
  entry(group, expense, "expense", expense.title, categories);

/**
 * O dinheiro que passou pelo bolso da pessoa neste grupo: o que ela pagou, inteiro, e cada acerto confirmado.
 * Acerto só conta depois de o racha fechar; o que foi pago pelo plano continua valendo se ele for reaberto.
 */
export function groupTransactions(group: SplitGroup, categories: Category[]): Transaction[] {
  const me = group.members.find((m) => m.isCurrentUser)?.id;
  if (!me || group.isInvite) return [];
  const nameOf = (id: string) => group.members.find((m) => m.id === id)?.name ?? "Alguém";
  return [
    ...group.expenses
      .filter((e) => e.paidByMemberId === me && isUsable(e.id, e.amountCents))
      .map((e) => expenseTransaction(group, e, categories)),
    ...(group.payments ?? [])
      .filter((p) => paymentState(p) === "paid" && (group.plan || p.id.startsWith("plan_")) && isUsable(p.id, p.amountCents))
      .filter((p) => (p.toMemberId === me) !== (p.fromMemberId === me))
      .map((p) =>
        p.toMemberId === me
          ? entry(group, p, "income", `${nameOf(p.fromMemberId)} pagou: ${group.name}`, categories)
          : entry(group, p, "expense", `Acerto com ${nameOf(p.toMemberId)}: ${group.name}`, categories)
      ),
  ];
}

/** O que falta criar, corrigir e tirar para os lançamentos da pessoa acompanharem os grupos. Vazio = tudo em dia. */
export function syncGroupTransactions(groups: SplitGroup[], transactions: Transaction[], categories: Category[]) {
  const byId = new Map(transactions.map((t) => [t.id, t]));
  const missing: Transaction[] = [];
  const changed: Transaction[] = [];
  const removedIds: string[] = [];

  for (const group of groups) {
    // Um id repetido no grupo, com valores diferentes, faria a correção ir e voltar sem fim.
    const expected = [...new Map(groupTransactions(group, categories).map((t) => [t.id, t])).values()];
    for (const next of expected) {
      const current = byId.get(next.id);
      if (!current) {
        missing.push(next);
        // Dois grupos com o mesmo gasto (cópia restaurada): só um lançamento.
        byId.set(next.id, next);
        continue;
      }
      // De outro grupo ou da própria pessoa: não é nosso para mexer.
      if (current.groupExpenseRef?.groupId !== group.id) continue;
      if (current.amountCents === next.amountCents && current.dateISO === next.dateISO && current.type === next.type) continue;
      changed.push({ ...next, title: current.title, categoryId: current.type === next.type ? current.categoryId : next.categoryId, notes: current.notes, createdAtISO: current.createdAtISO });
    }
    const expectedIds = new Set(expected.map((t) => t.id));
    for (const t of transactions) {
      if (t.groupExpenseRef?.groupId === group.id && isLedgerId(t.id) && !expectedIds.has(t.id)) removedIds.push(t.id);
    }
  }
  return { missing, changed, removedIds };
}
