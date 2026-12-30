import { computePeriodMetrics } from "@/lib/finance/analytics";
import { paymentState } from "@/lib/finance/paymentState";
import { groupTransfers, type TransferStatus } from "@/lib/finance/settlement";
import { formatMonthLabel, shiftMonthKey } from "@/lib/utils";
import type { SplitGroup, Transaction } from "@/types/finance";

export interface SpendingPacePoint {
  day: number;
  /** `null` nos dias que ainda não chegaram ou que o mês não tem. */
  currentCents: number | null;
  previousCents: number | null;
}

function runningTotal(transactions: Transaction[], monthKey: string, lastDay: number): (number | null)[] {
  const byDay = new Array<number>(32).fill(0);
  for (const t of transactions) {
    if (t.type === "expense" && t.dateISO.startsWith(monthKey)) byDay[Number(t.dateISO.slice(8))] += t.amountCents;
  }
  let total = 0;
  return Array.from({ length: 31 }, (_, i) => (i + 1 > lastDay ? null : (total += byDay[i + 1])));
}

/** Saídas acumuladas dia a dia, ao lado do mês anterior. No mês em andamento, para em hoje. */
export function computeSpendingPace(transactions: Transaction[], monthKey: string, todayISO: string): SpendingPacePoint[] {
  const lastDayOf = (key: string) => {
    const [y, m] = key.split("-").map(Number);
    return new Date(y, m, 0).getDate();
  };
  const previousKey = shiftMonthKey(monthKey, -1);
  const current = runningTotal(
    transactions,
    monthKey,
    todayISO.startsWith(monthKey) ? Number(todayISO.slice(8)) : lastDayOf(monthKey)
  );
  const previous = runningTotal(transactions, previousKey, lastDayOf(previousKey));
  return current.map((currentCents, i) => ({ day: i + 1, currentCents, previousCents: previous[i] }));
}

/** Diferença para o mês anterior no último dia já contado. `null` se o mês anterior não teve saída até ali. */
export function comparePace(pace: SpendingPacePoint[]): { currentCents: number; diffCents: number | null } {
  const last = pace.findLastIndex((p) => p.currentCents !== null);
  const currentCents = pace[last]?.currentCents ?? 0;
  // Dia 31 contra um mês de 30: vale o total do mês anterior.
  const previousCents = pace.slice(0, last + 1).findLast((p) => p.previousCents !== null)?.previousCents ?? 0;
  return { currentCents, diffCents: previousCents > 0 ? currentCents - previousCents : null };
}

export interface FixedVariablePoint {
  monthKey: string;
  label: string;
  fixedCents: number;
  variableCents: number;
}

/** Saídas fixas e variáveis nos seis meses que terminam em `monthKey`. */
export function computeFixedVariable(transactions: Transaction[], monthKey: string): FixedVariablePoint[] {
  return [-5, -4, -3, -2, -1, 0].map((offset) => {
    const key = shiftMonthKey(monthKey, offset);
    const metrics = computePeriodMetrics(transactions.filter((t) => t.competenceMonth === key));
    return {
      monthKey: key,
      label: formatMonthLabel(key).slice(0, 3),
      fixedCents: metrics.fixedExpenseCents,
      variableCents: metrics.variableExpenseCents,
    };
  });
}

/** Saídas de uma categoria em cada mês do ano. */
export function computeCategoryYear(transactions: Transaction[], categoryId: string, year: number) {
  return Array.from({ length: 12 }, (_, i) => {
    const monthKey = `${year}-${String(i + 1).padStart(2, "0")}`;
    return {
      label: formatMonthLabel(monthKey).slice(0, 3),
      cents: transactions
        .filter((t) => t.type === "expense" && t.categoryId === categoryId && t.competenceMonth === monthKey)
        .reduce((sum, t) => sum + t.amountCents, 0),
    };
  });
}

export interface OpenTransfer {
  key: string;
  name: string;
  group: SplitGroup;
  item: TransferStatus;
  netCents: number; // > 0 te deve, < 0 você deve
}

/** O que a pessoa ainda tem a pagar ou a receber, somando os grupos, do maior valor para o menor. */
export function myOpenTransfers(groups: SplitGroup[]): OpenTransfer[] {
  return groups
    .flatMap((group) => {
      const me = group.members.find((m) => m.isCurrentUser)?.id;
      return groupTransfers(group)
        .filter(({ transfer: t, payment }) => (t.fromMemberId === me || t.toMemberId === me) && paymentState(payment) !== "paid")
        .map((item) => {
          const { fromMemberId, toMemberId, amountCents } = item.transfer;
          const otherId = fromMemberId === me ? toMemberId : fromMemberId;
          return {
            key: `${group.id}:${item.id ?? otherId}`,
            name: group.members.find((m) => m.id === otherId)?.name ?? "Participante",
            group,
            item,
            netCents: toMemberId === me ? amountCents : -amountCents,
          };
        });
    })
    .sort((a, b) => Math.abs(b.netCents) - Math.abs(a.netCents));
}
