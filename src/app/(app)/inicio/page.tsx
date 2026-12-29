"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, Plus, ScanLine } from "lucide-react";
import { useFinance } from "@/context/FinanceContext";
import { computePeriodMetrics } from "@/lib/finance/analytics";
import { computeBudgets, computeInsights, listBills, monthElapsed } from "@/lib/finance/insights";
import { computeMyPosition } from "@/lib/finance/splitwise";
import { formatBRL, getCurrentMonthKey, getTodayISO } from "@/lib/utils";
import { BillsCard } from "@/components/BillsCard";
import { BudgetsCard } from "@/components/BudgetsCard";
import { MonthBalance } from "@/components/MonthBalance";
import { QuickDailyExpenseCard } from "@/components/QuickDailyExpenseCard";
import { TransactionModal } from "@/components/TransactionModal";
import { MonthSwitcher } from "@/components/ui/MonthSwitcher";

export default function DashboardPage() {
  const { transactions, categories, groups, storageMode, startEmpty } = useFinance();
  const [monthKey, setMonthKey] = useState(getCurrentMonthKey);
  const [modalOpen, setModalOpen] = useState(false);
  const todayISO = getTodayISO();

  const monthTransactions = useMemo(
    () =>
      transactions
        .filter((t) => t.competenceMonth === monthKey)
        .sort((a, b) => b.dateISO.localeCompare(a.dateISO)),
    [transactions, monthKey]
  );
  const metrics = useMemo(() => computePeriodMetrics(monthTransactions), [monthTransactions]);
  const budgets = useMemo(() => computeBudgets(monthTransactions, categories), [monthTransactions, categories]);
  const bills = useMemo(() => listBills(transactions, monthKey, todayISO), [transactions, monthKey, todayISO]);
  const insights = useMemo(
    () => computeInsights(transactions, categories, monthKey, todayISO),
    [transactions, categories, monthKey, todayISO]
  );
  const position = useMemo(() => computeMyPosition(groups), [groups]);
  const dailyTransactions = useMemo(
    () => monthTransactions.filter((t) => t.type === "expense" && t.nature === "variable" && t.status === "paid"),
    [monthTransactions]
  );
  const isSample = storageMode === "local" && transactions.some((t) => t.id.startsWith("tx_seed_"));

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <MonthSwitcher monthKey={monthKey} onChange={setMonthKey} />
        <div className="flex gap-2">
          <Link href="/scanner" className="btn-quiet flex-1 sm:flex-none">
            <ScanLine className="h-4 w-4" /> Ler nota
          </Link>
          <button onClick={() => setModalOpen(true)} className="btn-primary flex-1 sm:flex-none">
            <Plus className="h-4 w-4" /> Lançar
          </button>
        </div>
      </div>

      {isSample && (
        <div className="flex flex-col gap-2 rounded-2xl bg-brand-tint px-5 py-3 text-sm sm:flex-row sm:items-center sm:justify-between">
          <p>Estes são dados de exemplo, para você conhecer o app.</p>
          <button
            onClick={() => {
              if (window.confirm("Apagar tudo que está neste aparelho e começar do zero?")) startEmpty();
            }}
            className="min-h-11 self-start font-semibold text-brand underline underline-offset-4 sm:self-auto"
          >
            Começar com os meus
          </button>
        </div>
      )}

      <MonthBalance metrics={metrics} monthKey={monthKey} todayISO={todayISO} />

      <div className="grid items-start gap-6 lg:grid-cols-5">
        <div className="min-w-0 space-y-6 lg:col-span-3">
          <BillsCard bills={bills} todayISO={todayISO} />
          <QuickDailyExpenseCard monthKey={monthKey} dailyTransactions={dailyTransactions} />
        </div>

        <div className="min-w-0 space-y-6 lg:col-span-2">
          {insights.length > 0 && (
            <section>
              <h2 className="card-title">Vale saber</h2>
              <ul className="mt-2 divide-y divide-line border-y border-line">
                {insights.map((insight) => {
                  const Icon = insight.tone === "attention" ? ArrowUpRight : ArrowDownRight;
                  return (
                    <li key={insight.id} className="flex gap-3 py-3 text-sm">
                      <Icon
                        className={`mt-0.5 h-4 w-4 shrink-0 ${insight.tone === "attention" ? "text-outflow" : "text-inflow"}`}
                        aria-hidden="true"
                      />
                      {insight.text}
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          <BudgetsCard budgets={budgets} elapsed={monthElapsed(monthKey, todayISO)} />

          {groups.length > 0 && (
            <Link href="/grupos" className="card block transition-colors duration-100 hover:border-brand">
              <h2 className="card-title">Grupos</h2>
              {position.oweCents === 0 && position.receiveCents === 0 ? (
                <p className="mt-1 text-sm text-muted">Tudo acertado com todo mundo.</p>
              ) : (
                <dl className="mt-3 grid grid-cols-2 gap-4">
                  <div>
                    <dt className="text-sm text-muted">Te devem</dt>
                    <dd className="text-xl font-bold text-inflow">{formatBRL(position.receiveCents)}</dd>
                  </div>
                  <div>
                    <dt className="text-sm text-muted">Você deve</dt>
                    <dd className="text-xl font-bold text-outflow">{formatBRL(position.oweCents)}</dd>
                  </div>
                </dl>
              )}
            </Link>
          )}
        </div>
      </div>

      {modalOpen && <TransactionModal onClose={() => setModalOpen(false)} defaultMonthKey={monthKey} />}
    </div>
  );
}
