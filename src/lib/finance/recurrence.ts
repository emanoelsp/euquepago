import { generateId, getTodayISO } from "@/lib/utils";
import type { RecurrenceRule, Transaction, TransactionStatus, TransactionType } from "@/types/finance";

export interface CreateFixedSeriesInput {
  type: TransactionType;
  title: string;
  amountCents: number;
  categoryId: string;
  startDateISO: string;
  repeatMonths: number | null; // null = todos os meses, sem prazo
  firstInstallmentStatus?: TransactionStatus;
  notes?: string;
  todayISO?: string;
}

export type EditScope = "single" | "future";

export function withDay(dateISO: string, day: number): string {
  const [y, m] = dateISO.split("-").map(Number);
  const lastDay = new Date(y, m, 0).getDate();
  return `${dateISO.slice(0, 7)}-${String(Math.min(day || 1, lastDay)).padStart(2, "0")}`;
}

export function addMonthsClampedISO(startDateISO: string, monthOffset: number): string {
  const [y, m, d] = startDateISO.split("-").map(Number);
  const monthIndex = y * 12 + (m - 1) + monthOffset;
  const month = String((monthIndex % 12) + 1).padStart(2, "0");
  return withDay(`${Math.floor(monthIndex / 12)}-${month}-01`, d);
}

/** Fixo sem prazo fica lançado até dezembro do ano que vem e avança sozinho a cada ano. */
export function continuousHorizon(todayISO: string): string {
  return `${Number(todayISO.slice(0, 4)) + 1}-12`;
}

function installmentsUntil(startDateISO: string, monthKey: string): number {
  const [y1, m1] = startDateISO.split("-").map(Number);
  const [y2, m2] = monthKey.split("-").map(Number);
  return (y2 - y1) * 12 + (m2 - m1) + 1;
}

function buildInstallment(rule: RecurrenceRule, index: number, status: TransactionStatus, notes?: string): Transaction {
  const dateISO = withDay(addMonthsClampedISO(`${rule.startDateISO.slice(0, 7)}-01`, index - 1), rule.dayOfMonth);
  return {
    // Id previsível: dois aparelhos gerando o mesmo mês gravam o mesmo documento.
    id: `${rule.id}_${index}`,
    type: rule.type,
    nature: "fixed",
    title: rule.title,
    amountCents: rule.amountCents,
    dateISO,
    competenceMonth: dateISO.slice(0, 7),
    status,
    categoryId: rule.categoryId,
    notes,
    recurrenceId: rule.id,
    installmentIndex: index,
    totalInstallments: rule.repeatMonths,
    createdAtISO: new Date().toISOString(),
  };
}

export function buildFixedSeries(input: CreateFixedSeriesInput): {
  rule: RecurrenceRule;
  transactions: Transaction[];
} {
  const todayISO = input.todayISO ?? getTodayISO();
  const isContinuous = input.repeatMonths === null;
  const count = isContinuous
    ? Math.max(12, installmentsUntil(input.startDateISO, continuousHorizon(todayISO)))
    : Math.max(1, Math.min(input.repeatMonths ?? 1, 60));

  const rule: RecurrenceRule = {
    id: generateId("rec"),
    type: input.type,
    title: input.title.trim(),
    amountCents: input.amountCents,
    categoryId: input.categoryId,
    startDateISO: input.startDateISO,
    repeatMonths: isContinuous ? null : count,
    dayOfMonth: Number(input.startDateISO.split("-")[2]) || 1,
    active: true,
    generatedThrough: count,
    createdAtISO: new Date().toISOString(),
  };

  const transactions = Array.from({ length: count }, (_, i) => {
    const tx = buildInstallment(rule, i + 1, "pending", input.notes);
    // Meses que já passaram seguem a situação escolhida para o primeiro.
    const inherits = i === 0 || tx.dateISO <= todayISO;
    return inherits ? { ...tx, status: input.firstInstallmentStatus ?? "pending" } : tx;
  });

  return { rule, transactions };
}

/** Gera os meses que faltam dos fixos sem prazo até o horizonte. */
export function extendContinuous(
  recurrences: RecurrenceRule[],
  transactions: Transaction[],
  todayISO: string
): { rules: RecurrenceRule[]; transactions: Transaction[] } {
  const rules: RecurrenceRule[] = [];
  const created: Transaction[] = [];

  for (const rule of recurrences) {
    if (rule.repeatMonths !== null || !rule.active) continue;
    let last = rule.generatedThrough;
    if (last === undefined) {
      // Série antiga, que sempre tinha 12 meses: se falta o final, a pessoa a encerrou.
      last = Math.max(0, ...transactions.filter((t) => t.recurrenceId === rule.id).map((t) => t.installmentIndex ?? 0));
      if (last < 12) continue;
    }
    const target = installmentsUntil(rule.startDateISO, continuousHorizon(todayISO));
    if (target <= last) continue;
    for (let index = last + 1; index <= target; index++) created.push(buildInstallment(rule, index, "pending"));
    rules.push({ ...rule, generatedThrough: target });
  }

  return { rules, transactions: created };
}

/** Aplica a edição de um lançamento; em "future", também nos próximos meses e na regra que gera os seguintes. */
export function applyEdit(
  transactions: Transaction[],
  recurrences: RecurrenceRule[],
  edited: Transaction,
  scope: EditScope
): { changed: Transaction[]; rule?: RecurrenceRule } {
  const original = transactions.find((t) => t.id === edited.id);
  const changed: Transaction[] = [{ ...edited, competenceMonth: edited.dateISO.slice(0, 7) }];
  if (scope === "single" || !original || !edited.recurrenceId) return { changed };

  const newDay = Number(edited.dateISO.slice(8));
  const dayChanged = original.dateISO.slice(8) !== edited.dateISO.slice(8);
  const shared = {
    type: edited.type,
    title: edited.title,
    amountCents: edited.amountCents,
    categoryId: edited.categoryId,
  };

  for (const tx of transactions) {
    if (tx.recurrenceId !== edited.recurrenceId || (tx.installmentIndex ?? 0) <= (edited.installmentIndex ?? 0)) continue;
    changed.push({ ...tx, ...shared, notes: edited.notes, dateISO: dayChanged ? withDay(tx.dateISO, newDay) : tx.dateISO });
  }

  const rule = recurrences.find((r) => r.id === edited.recurrenceId);
  return { changed, rule: rule && { ...rule, ...shared, dayOfMonth: dayChanged ? newDay : rule.dayOfMonth } };
}
