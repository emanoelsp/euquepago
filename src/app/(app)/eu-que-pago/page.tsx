"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { Plus, ScanLine } from "lucide-react";
import {
  Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { BillsCard } from "@/components/BillsCard";
import { BudgetsCard } from "@/components/BudgetsCard";
import { CashFlowCard } from "@/components/CashFlowCard";
import { InsightsCard } from "@/components/InsightsCard";
import { RecentTransactions } from "@/components/RecentTransactions";
import { TransactionModal } from "@/components/TransactionModal";
import { CHART, ChartCard, legendText, TOOLTIP, X_AXIS, Y_AXIS } from "@/components/ui/ChartCard";
import { CategoryIcon } from "@/components/ui/CategoryIcon";
import { MonthSwitcher } from "@/components/ui/MonthSwitcher";
import { RankedBars } from "@/components/ui/RankedBars";
import { useFinance } from "@/context/FinanceContext";
import { computeByCategory, computePeriodMetrics } from "@/lib/finance/analytics";
import { comparePace, computeFixedVariable, computeSpendingPace } from "@/lib/finance/dashboards";
import { computeBudgets, computeInsights, listBills, monthElapsed } from "@/lib/finance/insights";
import { cn, formatBRL, formatMonthLabel, getCurrentMonthKey, getTodayISO, shiftMonthKey } from "@/lib/utils";

const RECENT = 6;

export default function EuQuePagoPage() {
  const { transactions, categories } = useFinance();
  const [monthKey, setMonthKey] = useState(getCurrentMonthKey);
  const [creating, setCreating] = useState(false);
  const todayISO = getTodayISO();

  const month = useMemo(() => transactions.filter((t) => t.competenceMonth === monthKey), [transactions, monthKey]);
  const metrics = useMemo(() => computePeriodMetrics(month), [month]);
  const pace = useMemo(() => computeSpendingPace(transactions, monthKey, todayISO), [transactions, monthKey, todayISO]);
  const history = useMemo(() => computeFixedVariable(transactions, monthKey), [transactions, monthKey]);

  const thisMonth = formatMonthLabel(monthKey).split(" ")[0];
  const lastMonth = formatMonthLabel(shiftMonthKey(monthKey, -1)).split(" ")[0];
  const isCurrentMonth = todayISO.startsWith(monthKey);
  const { currentCents, diffCents } = comparePace(pace);
  const recent = month
    .filter((t) => t.dateISO <= todayISO)
    .sort((a, b) => b.dateISO.localeCompare(a.dateISO))
    .slice(0, RECENT);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="page-title">Eu que pago</h1>
          <MonthSwitcher monthKey={monthKey} onChange={setMonthKey} isTitle={false} />
        </div>
        <div className="flex gap-2">
          <Link href="/scanner" className="btn-quiet flex-1 sm:flex-none">
            <ScanLine className="h-4 w-4" /> Ler nota
          </Link>
          <button onClick={() => setCreating(true)} className="btn-primary flex-1 sm:flex-none">
            <Plus className="h-4 w-4" /> Lançar
          </button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <ChartCard
          className="lg:col-span-3"
          title={isCurrentMonth ? "Saídas até hoje" : `Saídas de ${thisMonth}`}
          headline={
            <>
              <p className="display mt-3 text-5xl">{formatBRL(currentCents)}</p>
              {diffCents !== null && (
                <p className={cn("mt-2 font-semibold", diffCents > 0 ? "text-outflow" : "text-inflow")}>
                  {diffCents === 0
                    ? `Igual a ${lastMonth}`
                    : `${formatBRL(Math.abs(diffCents))} a ${diffCents > 0 ? "mais" : "menos"} que em ${lastMonth}`}
                  {isCurrentMonth && ", até o mesmo dia"}
                </p>
              )}
            </>
          }
          empty={pace.every((p) => !p.currentCents && !p.previousCents) && "Lance uma saída e veja aqui o ritmo do mês."}
          table={{
            headers: ["Dia", thisMonth, lastMonth],
            rows: pace.map((p) => [String(p.day), p.currentCents, p.previousCents]),
          }}
        >
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={pace} margin={{ right: 12, top: 8 }}>
              <CartesianGrid vertical={false} stroke={CHART.grid} />
              <XAxis dataKey="day" {...X_AXIS} interval={4} />
              <YAxis {...Y_AXIS} />
              <Tooltip {...TOOLTIP} cursor={{ stroke: CHART.context }} labelFormatter={(day) => `Dia ${day}`} />
              <Legend formatter={legendText} iconType="plainline" />
              <Line dataKey="previousCents" name={lastMonth} stroke={CHART.context} strokeWidth={2} dot={false} isAnimationActive={false} />
              <Line dataKey="currentCents" name={thisMonth} stroke={CHART.main} strokeWidth={3} dot={false} activeDot={{ r: 5 }} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>
        <CashFlowCard metrics={metrics} />
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <BudgetsCard budgets={computeBudgets(month, categories)} elapsed={monthElapsed(monthKey, todayISO)} />
        <BillsCard bills={listBills(transactions, monthKey, todayISO)} todayISO={todayISO} />
        <RankedBars
          title="Para onde foi"
          items={computeByCategory(month, categories, "expense").map((c) => ({
            ...c,
            id: c.categoryId,
            icon: <CategoryIcon categoryId={c.categoryId} />,
          }))}
          empty="Nenhuma saída neste mês."
        />
        <RecentTransactions transactions={recent} categories={categories} />
        <InsightsCard insights={computeInsights(transactions, categories, monthKey, todayISO)} />
      </div>

      <ChartCard
        title="Fixas e variáveis"
        subtitle="Saídas dos últimos seis meses."
        empty={history.every((p) => p.fixedCents + p.variableCents === 0) && "Nenhuma saída nestes meses."}
        table={{
          headers: ["Mês", "Fixas", "Variáveis"],
          rows: history.map((p) => [formatMonthLabel(p.monthKey), p.fixedCents, p.variableCents]),
        }}
      >
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={history} margin={{ top: 8 }}>
            <CartesianGrid vertical={false} stroke={CHART.grid} />
            <XAxis dataKey="label" {...X_AXIS} />
            <YAxis {...Y_AXIS} />
            <Tooltip {...TOOLTIP} />
            <Legend formatter={legendText} />
            <Bar dataKey="fixedCents" name="Fixas" stackId="s" fill={CHART.main} stroke="#fff" maxBarSize={24} isAnimationActive={false} />
            <Bar dataKey="variableCents" name="Variáveis" stackId="s" fill={CHART.second} stroke="#fff" radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>

      {creating && <TransactionModal onClose={() => setCreating(false)} defaultMonthKey={monthKey} />}
    </div>
  );
}
