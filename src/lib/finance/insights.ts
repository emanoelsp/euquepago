import { computeByCategory, computePeriodMetrics } from "@/lib/finance/analytics";
import { formatBRL, shiftMonthKey } from "@/lib/utils";
import type { Category, Transaction } from "@/types/finance";

const DAY_MS = 86_400_000;

export function daysBetween(fromISO: string, toISO: string): number {
  return Math.round((Date.parse(toISO) - Date.parse(fromISO)) / DAY_MS);
}

function lastDayOf(monthKey: string): number {
  const [y, m] = monthKey.split("-").map(Number);
  return new Date(y, m, 0).getDate();
}

/** Parte do mês que já passou, de 0 a 1; `null` fora do mês atual. */
export function monthElapsed(monthKey: string, todayISO: string): number | null {
  return todayISO.startsWith(monthKey) ? Number(todayISO.slice(8)) / lastDayOf(monthKey) : null;
}

/** Quanto dá para gastar por dia até o fim do mês, já descontadas as contas pendentes. */
export function dailyAllowance(
  balanceCents: number,
  monthKey: string,
  todayISO: string
): { perDayCents: number; daysLeft: number } | null {
  if (!todayISO.startsWith(monthKey) || balanceCents <= 0) return null;
  const daysLeft = lastDayOf(monthKey) - Number(todayISO.slice(8)) + 1;
  return { perDayCents: Math.floor(balanceCents / daysLeft), daysLeft };
}

/** Contas a pagar e a receber do mês, pendentes primeiro; no mês atual, inclui as atrasadas de meses anteriores. */
export function listBills(transactions: Transaction[], monthKey: string, todayISO: string): Transaction[] {
  const isCurrentMonth = todayISO.startsWith(monthKey);
  return transactions
    .filter((t) =>
      t.competenceMonth === monthKey
        ? t.nature === "fixed" || t.status === "pending" || t.cardId !== undefined
        : isCurrentMonth && t.status === "pending" && t.competenceMonth < monthKey
    )
    .sort((a, b) =>
      a.status === b.status ? a.dateISO.localeCompare(b.dateISO) : a.status === "pending" ? -1 : 1
    );
}

export interface Budget {
  category: Category;
  spentCents: number;
  limitCents: number;
  usage: number; // 1 = limite inteiro
}

/** Categorias com limite mensal, da mais apertada para a mais folgada. */
export function computeBudgets(monthTransactions: Transaction[], categories: Category[]): Budget[] {
  const spent = new Map(
    computeByCategory(monthTransactions, categories, "expense").map((item) => [item.categoryId, item.amountCents])
  );
  return categories
    .filter((c) => c.type !== "income" && (c.monthlyLimitCents ?? 0) > 0)
    .map((category) => {
      const limitCents = category.monthlyLimitCents ?? 0;
      const spentCents = spent.get(category.id) ?? 0;
      return { category, spentCents, limitCents, usage: spentCents / limitCents };
    })
    .sort((a, b) => b.usage - a.usage);
}

export interface Insight {
  id: string;
  tone: "good" | "attention";
  text: string;
}

const MIN_CHANGE_CENTS = 5_000;

/** Observações do mês. No mês em andamento, compara só até o mesmo dia do mês anterior. */
export function computeInsights(
  transactions: Transaction[],
  categories: Category[],
  monthKey: string,
  todayISO: string
): Insight[] {
  const previousKey = shiftMonthKey(monthKey, -1);
  const dayLimit = todayISO.startsWith(monthKey) ? todayISO.slice(8) : "31";
  const variableUntilDay = (key: string) =>
    transactions.filter(
      (t) =>
        t.type === "expense" && t.nature === "variable" && t.competenceMonth === key && t.dateISO.slice(8) <= dayLimit
    );
  const insights: Insight[] = [];

  const previous = computeByCategory(variableUntilDay(previousKey), categories, "expense");
  if (previous.length > 0) {
    const current = new Map(
      computeByCategory(variableUntilDay(monthKey), categories, "expense").map((c) => [c.categoryId, c.amountCents])
    );
    const changes = previous
      .map((p) => ({ ...p, diff: (current.get(p.categoryId) ?? 0) - p.amountCents }))
      .filter((c) => Math.abs(c.diff) >= MIN_CHANGE_CENTS && Math.abs(c.diff) >= c.amountCents * 0.2)
      .sort((a, b) => b.diff - a.diff);
    const rise = changes.find((c) => c.diff > 0);
    const drop = changes.findLast((c) => c.diff < 0);
    const when = todayISO.startsWith(monthKey) ? "nesta altura do mês passado" : "no mês anterior";
    if (rise) {
      insights.push({ id: "rise", tone: "attention", text: `${rise.name}: ${formatBRL(rise.diff)} a mais que ${when}.` });
    }
    if (drop) {
      insights.push({ id: "drop", tone: "good", text: `${drop.name}: ${formatBRL(-drop.diff)} a menos que ${when}.` });
    }
  }

  const month = computePeriodMetrics(transactions.filter((t) => t.competenceMonth === monthKey));
  // Aqui entra o que falta receber: no começo do mês, só o recebido daria um percentual absurdo.
  const expectedIncomeCents = month.totalIncomeCents + month.pendingIncomeCents;
  if (expectedIncomeCents > 0 && month.fixedExpenseCents > 0) {
    const share = Math.round((month.fixedExpenseCents / expectedIncomeCents) * 100);
    insights.push({
      id: "fixed",
      tone: share > 60 ? "attention" : "good",
      text: `As contas fixas levam ${share}% das entradas do mês${month.pendingIncomeCents > 0 ? ", contando o que falta receber" : ""}.`,
    });
  }
  return insights;
}
