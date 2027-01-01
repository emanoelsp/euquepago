"use client";

import React, { useMemo, useState } from "react";
import { BillsCard } from "@/components/BillsCard";
import { BudgetsCard } from "@/components/BudgetsCard";
import { MonthBalance } from "@/components/MonthBalance";
import { MonthSwitcher } from "@/components/ui/MonthSwitcher";
import { useFinance } from "@/context/FinanceContext";
import { computeMonthMetrics } from "@/lib/finance/analytics";
import { monthBills } from "@/lib/finance/bills";
import { computeBudgets, monthElapsed } from "@/lib/finance/insights";
import { getCurrentMonthKey, getTodayISO } from "@/lib/utils";

/** Três notas: quanto sobra, o que falta pagar e quanto ainda cabe. Gráfico fica em Relatórios. */
export default function EuQuePagoPage() {
  const { transactions, categories, cards } = useFinance();
  const [monthKey, setMonthKey] = useState(getCurrentMonthKey);
  const todayISO = getTodayISO();
  const month = useMemo(() => transactions.filter((t) => t.competenceMonth === monthKey), [transactions, monthKey]);

  return (
    <div className="space-y-6">
      <MonthSwitcher monthKey={monthKey} onChange={setMonthKey} />
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        <MonthBalance metrics={computeMonthMetrics(transactions, monthKey)} monthKey={monthKey} todayISO={todayISO} />
        <BillsCard key={monthKey} bills={monthBills(transactions, cards, monthKey, todayISO)} todayISO={todayISO} />
        <div className="lg:col-span-2">
          <BudgetsCard budgets={computeBudgets(month, categories)} elapsed={monthElapsed(monthKey, todayISO)} />
        </div>
      </div>
    </div>
  );
}
