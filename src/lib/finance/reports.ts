import { computePeriodMetrics, type PeriodMetrics } from "@/lib/finance/analytics";
import { daysBetween } from "@/lib/finance/insights";
import { addMonthsClampedISO, withDay } from "@/lib/finance/recurrence";
import type { Transaction } from "@/types/finance";

export type ReportMode = "monthly" | "annual" | "custom";

export interface Period {
  startISO: string;
  endISO: string;
}

export interface PeriodComparison {
  /** Período em andamento: os dois lados contam só até o mesmo ponto. */
  isPartial: boolean;
  currentPeriod: Period;
  previousPeriod: Period;
  current: PeriodMetrics;
  previous: PeriodMetrics;
}

export interface MonthlyAverage {
  months: number;
  incomeCents: number;
  expenseCents: number;
  balanceCents: number;
}

const MONTHS_FOR_AVERAGE = 6;

export function monthPeriod(monthKey: string): Period {
  return { startISO: `${monthKey}-01`, endISO: withDay(`${monthKey}-01`, 31) };
}

export function yearPeriod(year: number): Period {
  return { startISO: `${year}-01-01`, endISO: `${year}-12-31` };
}

export function transactionsIn(transactions: Transaction[], { startISO, endISO }: Period): Transaction[] {
  return transactions.filter((t) => t.dateISO >= startISO && t.dateISO <= endISO);
}

function addDaysISO(dateISO: string, days: number): string {
  const date = new Date(`${dateISO}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** Mês com o mês anterior, ano com o ano anterior, e período livre com os mesmos dias logo antes dele. */
export function comparePeriods(
  transactions: Transaction[],
  mode: ReportMode,
  period: Period,
  todayISO: string
): PeriodComparison | null {
  const isPartial = period.startISO <= todayISO && todayISO < period.endISO;
  const currentPeriod = isPartial ? { ...period, endISO: todayISO } : period;

  let previousPeriod: Period;
  if (mode === "custom") {
    const shift = -(daysBetween(period.startISO, period.endISO) + 1);
    previousPeriod = {
      startISO: addDaysISO(currentPeriod.startISO, shift),
      endISO: addDaysISO(currentPeriod.endISO, shift),
    };
  } else {
    const shift = mode === "monthly" ? -1 : -12;
    const previousEnd = addMonthsClampedISO(currentPeriod.endISO, shift);
    previousPeriod = {
      startISO: addMonthsClampedISO(currentPeriod.startISO, shift),
      // Fevereiro fecha no dia 28, mas o janeiro que vem antes dele vai até o 31.
      endISO: isPartial ? previousEnd : withDay(previousEnd, 31),
    };
  }

  const previousTransactions = transactionsIn(transactions, previousPeriod);
  if (previousTransactions.length === 0) return null;
  return {
    isPartial,
    currentPeriod,
    previousPeriod,
    current: computePeriodMetrics(transactionsIn(transactions, currentPeriod)),
    previous: computePeriodMetrics(previousTransactions),
  };
}

/**
 * Média dos meses já encerrados, a partir do primeiro mês com lançamento. No relatório de um mês, usa os
 * seis anteriores a ele; no de ano ou período, os meses inteiros que cabem nele.
 */
export function computeMonthlyAverage(
  transactions: Transaction[],
  mode: ReportMode,
  period: Period,
  todayISO: string
): MonthlyAverage | null {
  if (transactions.length === 0) return null;
  const firstMonth = transactions.reduce((min, t) => (t.competenceMonth < min ? t.competenceMonth : min), "9999-12");
  const range: Period =
    mode === "monthly"
      ? {
          startISO: addMonthsClampedISO(period.startISO, -MONTHS_FOR_AVERAGE),
          endISO: addDaysISO(period.startISO, -1),
        }
      : period;

  const months: string[] = [];
  let start = `${range.startISO.slice(0, 7)}-01`;
  while (start <= range.endISO) {
    const month = monthPeriod(start.slice(0, 7));
    const isWhole = month.startISO >= range.startISO && month.endISO <= range.endISO;
    if (isWhole && month.endISO < todayISO && start.slice(0, 7) >= firstMonth) months.push(start.slice(0, 7));
    start = addMonthsClampedISO(start, 1);
  }
  if (months.length === 0) return null;

  const included = new Set(months);
  const totals = computePeriodMetrics(transactions.filter((t) => included.has(t.competenceMonth)));
  const incomeCents = Math.round(totals.totalIncomeCents / months.length);
  const expenseCents = Math.round(totals.totalExpenseCents / months.length);
  return { months: months.length, incomeCents, expenseCents, balanceCents: incomeCents - expenseCents };
}
