import type { Category, Transaction, TransactionType } from "@/types/finance";

/** Entrada só conta depois de recebida; saída conta desde que foi lançada, para o saldo nunca prometer demais. */
export interface PeriodMetrics {
  totalIncomeCents: number;
  fixedIncomeCents: number;
  variableIncomeCents: number;
  totalExpenseCents: number;
  fixedExpenseCents: number;
  variableExpenseCents: number;
  paidExpenseCents: number;
  pendingExpenseCents: number;
  balanceCents: number;
  /** Fora de `totalIncomeCents` e do saldo. */
  pendingIncomeCents: number;
  savingsRatePercent: number;
}

export interface CategoryBreakdownItem {
  categoryId: string;
  name: string;
  color: string;
  amountCents: number;
  sharePercent: number;
}

export interface MonthlySeriesPoint {
  monthKey: string;
  label: string;
  incomeCents: number;
  expenseCents: number;
  fixedExpenseCents: number;
  variableExpenseCents: number;
  balanceCents: number;
}

export function computePeriodMetrics(transactions: Transaction[]): PeriodMetrics {
  let pendingIncomeCents = 0;
  let fixedIncomeCents = 0;
  let variableIncomeCents = 0;
  let fixedExpenseCents = 0;
  let variableExpenseCents = 0;
  let paidExpenseCents = 0;
  let pendingExpenseCents = 0;

  for (const tx of transactions) {
    if (tx.type === "income") {
      if (tx.status === "pending") pendingIncomeCents += tx.amountCents;
      else if (tx.nature === "fixed") fixedIncomeCents += tx.amountCents;
      else variableIncomeCents += tx.amountCents;
    } else {
      if (tx.nature === "fixed") fixedExpenseCents += tx.amountCents;
      else variableExpenseCents += tx.amountCents;

      if (tx.status === "paid") paidExpenseCents += tx.amountCents;
      else pendingExpenseCents += tx.amountCents;
    }
  }

  const totalIncomeCents = fixedIncomeCents + variableIncomeCents;
  const totalExpenseCents = fixedExpenseCents + variableExpenseCents;
  const balanceCents = totalIncomeCents - totalExpenseCents;
  const savingsRatePercent =
    totalIncomeCents > 0 ? (balanceCents / totalIncomeCents) * 100 : 0;

  return {
    totalIncomeCents,
    fixedIncomeCents,
    variableIncomeCents,
    totalExpenseCents,
    fixedExpenseCents,
    variableExpenseCents,
    paidExpenseCents,
    pendingExpenseCents,
    balanceCents,
    pendingIncomeCents,
    savingsRatePercent,
  };
}

export interface MonthMetrics extends PeriodMetrics {
  /** Saldo acumulado até o fim do mês anterior; negativo quando faltou. */
  carriedCents: number;
  /** `carriedCents` mais o saldo do próprio mês. */
  closingCents: number;
  /** A receber do mês e dos anteriores, fora de `closingCents`. */
  openIncomeCents: number;
}

/** O mês com o saldo que veio dos anteriores. Não é gravado: mudou um mês passado, os seguintes acompanham. */
export function computeMonthMetrics(transactions: Transaction[], monthKey: string): MonthMetrics {
  const month = computePeriodMetrics(transactions.filter((t) => t.competenceMonth === monthKey));
  const before = computePeriodMetrics(transactions.filter((t) => t.competenceMonth < monthKey));
  return {
    ...month,
    carriedCents: before.balanceCents,
    closingCents: before.balanceCents + month.balanceCents,
    openIncomeCents: before.pendingIncomeCents + month.pendingIncomeCents,
  };
}

export function computeByCategory(
  transactions: Transaction[],
  categories: Category[],
  type: TransactionType
): CategoryBreakdownItem[] {
  const catMap = new Map(categories.map((c) => [c.id, c]));
  const totals = new Map<string, number>();
  let total = 0;

  for (const tx of transactions) {
    if (tx.type !== type || (type === "income" && tx.status === "pending")) continue;
    totals.set(tx.categoryId, (totals.get(tx.categoryId) ?? 0) + tx.amountCents);
    total += tx.amountCents;
  }

  const items: CategoryBreakdownItem[] = [];
  for (const [categoryId, amountCents] of totals.entries()) {
    const cat = catMap.get(categoryId);
    items.push({
      categoryId,
      name: cat?.name ?? "Outros",
      color: cat?.color ?? "#64748b",
      amountCents,
      sharePercent: total > 0 ? (amountCents / total) * 100 : 0,
    });
  }

  return items.sort((a, b) => b.amountCents - a.amountCents);
}

const MONTH_SHORT = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

export function computeAnnualSeries(transactions: Transaction[], year: number): MonthlySeriesPoint[] {
  const points: MonthlySeriesPoint[] = [];

  for (let m = 1; m <= 12; m++) {
    const monthKey = `${year}-${String(m).padStart(2, "0")}`;
    const monthTxs = transactions.filter((t) => t.competenceMonth === monthKey);
    const metrics = computePeriodMetrics(monthTxs);

    points.push({
      monthKey,
      label: MONTH_SHORT[m - 1],
      incomeCents: metrics.totalIncomeCents,
      expenseCents: metrics.totalExpenseCents,
      fixedExpenseCents: metrics.fixedExpenseCents,
      variableExpenseCents: metrics.variableExpenseCents,
      balanceCents: metrics.balanceCents,
    });
  }

  return points;
}
