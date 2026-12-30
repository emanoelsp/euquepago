"use client";

import React, { useMemo, useState } from "react";
import { Download } from "lucide-react";
import {
  Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { InsightsCard } from "@/components/InsightsCard";
import { ReportNote } from "@/components/ReportNote";
import { CHART, ChartCard, legendText, TOOLTIP, X_AXIS, Y_AXIS } from "@/components/ui/ChartCard";
import { RankedBars } from "@/components/ui/RankedBars";
import { Segmented } from "@/components/ui/Segmented";
import { useFinance } from "@/context/FinanceContext";
import {
  computeAnnualSeries, computeByCategory, computePeriodMetrics, type CategoryBreakdownItem, type PeriodMetrics,
} from "@/lib/finance/analytics";
import { comparePace, computeCategoryYear, computeFixedVariable, computeSpendingPace } from "@/lib/finance/dashboards";
import { computeInsights } from "@/lib/finance/insights";
import { isValidDateISO } from "@/lib/finance/receipt";
import {
  comparePeriods, computeMonthlyAverage, monthPeriod, transactionsIn, yearPeriod,
  type MonthlyAverage, type Period, type PeriodComparison, type ReportMode,
} from "@/lib/finance/reports";
import { cn, downloadCSV, formatBRL, formatDateBR, formatMonthLabel, getTodayISO, shiftMonthKey } from "@/lib/utils";
import type { Transaction } from "@/types/finance";

interface Report {
  scoped: Transaction[];
  metrics: PeriodMetrics;
  comparison: PeriodComparison | null;
  average: MonthlyAverage | null;
  expenseByCategory: CategoryBreakdownItem[];
}

/** Uma página: a nota do período, para onde foi e como os meses se comparam. */
export default function RelatoriosPage() {
  const { transactions, categories } = useFinance();
  const todayISO = getTodayISO();
  const currentYear = Number(todayISO.slice(0, 4));

  const [mode, setMode] = useState<ReportMode>("monthly");
  const [selectedMonth, setSelectedMonth] = useState(todayISO.slice(0, 7));
  const [selectedYear, setSelectedYear] = useState(currentYear);
  const [startDate, setStartDate] = useState(`${currentYear}-01-01`);
  const [endDate, setEndDate] = useState(todayISO);

  const period = useMemo<Period | null>(() => {
    if (mode === "monthly") return selectedMonth ? monthPeriod(selectedMonth) : null;
    if (mode === "annual") return yearPeriod(selectedYear);
    const isValid = isValidDateISO(startDate) && isValidDateISO(endDate) && startDate <= endDate;
    return isValid ? { startISO: startDate, endISO: endDate } : null;
  }, [mode, selectedMonth, selectedYear, startDate, endDate]);

  const years = useMemo(() => {
    const used = transactions.map((t) => Number(t.dateISO.slice(0, 4)));
    return [...new Set([...used, currentYear - 1, currentYear, currentYear + 1])].sort((a, b) => b - a);
  }, [transactions, currentYear]);

  const report = useMemo<Report | null>(() => {
    if (!period) return null;
    const scoped = transactionsIn(transactions, period);
    return {
      scoped,
      metrics: computePeriodMetrics(scoped),
      comparison: comparePeriods(transactions, mode, period, todayISO),
      average: computeMonthlyAverage(transactions, mode, period, todayISO),
      expenseByCategory: computeByCategory(scoped, categories, "expense"),
    };
  }, [transactions, categories, mode, period, todayISO]);

  const chartYear = period ? Number(period.endISO.slice(0, 4)) : currentYear;

  const handleExportCSV = () => {
    if (!report || !period) return;
    const categoryNames = new Map(categories.map((c) => [c.id, c.name]));
    const headers = ["Data", "Descrição", "Tipo", "Natureza", "Categoria", "Status", "Valor (BRL)"];
    const rows = report.scoped.map((t) => [
      formatDateBR(t.dateISO),
      t.title,
      t.type === "income" ? "Entrada" : "Saída",
      t.nature === "fixed" ? "Fixo" : "Variável",
      categoryNames.get(t.categoryId) ?? "Outros",
      t.status === "paid" ? "Pago/Recebido" : "Pendente",
      (t.amountCents / 100).toFixed(2).replace(".", ","),
    ]);
    downloadCSV(`eu-que-pago-${period.startISO}-a-${period.endISO}.csv`, headers, rows);
  };

  return (
    <div className="space-y-6">
      <h1 className="page-title">Relatórios</h1>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <Segmented
          label="Tipo de período"
          value={mode}
          onChange={setMode}
          className="bg-line/60"
          options={[
            { value: "monthly", label: "Mês" },
            { value: "annual", label: "Ano" },
            { value: "custom", label: "Período" },
          ]}
        />
        {mode === "monthly" && (
          <input
            type="month"
            aria-label="Mês"
            min="2000-01"
            max="2099-12"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="field sm:w-52"
          />
        )}
        {mode === "annual" && (
          <select
            aria-label="Ano"
            value={selectedYear}
            onChange={(e) => setSelectedYear(Number(e.target.value))}
            className="field sm:w-32"
          >
            {years.map((year) => (
              <option key={year}>{year}</option>
            ))}
          </select>
        )}
        {mode === "custom" && (
          <div className="flex items-center gap-2">
            <input
              type="date"
              aria-label="De"
              min="2000-01-01"
              max="2099-12-31"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="field min-w-0 px-2 sm:w-40"
            />
            <span className="text-sm text-muted">até</span>
            <input
              type="date"
              aria-label="Até"
              min="2000-01-01"
              max="2099-12-31"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="field min-w-0 px-2 sm:w-40"
            />
          </div>
        )}
      </div>

      {report ? (
        <>
          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
            <ReportNote metrics={report.metrics} comparison={report.comparison} average={report.average} mode={mode} />
            <Destinations items={report.expenseByCategory} year={chartYear} />
          </div>
          {mode === "monthly" && <MonthCharts monthKey={selectedMonth} todayISO={todayISO} />}
          <YearChart year={chartYear} />
          <button onClick={handleExportCSV} disabled={report.scoped.length === 0} className="btn-quiet w-full sm:w-auto">
            <Download className="h-4 w-4" /> Baixar planilha do período
          </button>
        </>
      ) : (
        <p role="status" className="card py-14 text-center">
          Escolha um período em que a data inicial venha antes da final.
        </p>
      )}
    </div>
  );
}

/** Tocar numa categoria mostra o ano dela. */
function Destinations({ items, year }: { items: CategoryBreakdownItem[]; year: number }) {
  const { transactions, categories } = useFinance();
  const [chosenId, setChosenId] = useState<string | null>(null);
  const chosen = items.find((c) => c.categoryId === chosenId);
  const limitCents = categories.find((c) => c.id === chosenId)?.monthlyLimitCents;
  const series = chosen ? computeCategoryYear(transactions, chosen.categoryId, year) : [];
  return (
    <div className="min-w-0 space-y-6">
      <RankedBars
        title="Pra onde foi"
        items={items.map((c) => ({ ...c, id: c.categoryId }))}
        empty="Nenhuma saída neste período."
        selectedId={chosenId}
        onSelect={(id) => setChosenId(id === chosenId ? null : id)}
      />
      {chosen && (
        <ChartCard
          title={`${chosen.name} em ${year}`}
          subtitle={limitCents ? `A linha é o seu limite, ${formatBRL(limitCents)}.` : undefined}
          table={{ headers: ["Mês", "Saídas"], rows: series.map((p) => [p.label, p.cents]) }}
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={series} margin={{ top: 8 }}>
              <CartesianGrid vertical={false} stroke={CHART.grid} />
              <XAxis dataKey="label" {...X_AXIS} />
              <YAxis {...Y_AXIS} domain={[0, (max: number) => Math.max(max, limitCents ?? 0)]} />
              <Tooltip {...TOOLTIP} />
              <Bar dataKey="cents" name="Saídas" fill={CHART.main} radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
              {limitCents && <ReferenceLine y={limitCents} stroke="oklch(0.49 0.025 262)" strokeWidth={1.5} strokeDasharray="6 4" />}
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      )}
    </div>
  );
}

function MonthCharts({ monthKey, todayISO }: { monthKey: string; todayISO: string }) {
  const { transactions, categories } = useFinance();
  const pace = useMemo(() => computeSpendingPace(transactions, monthKey, todayISO), [transactions, monthKey, todayISO]);
  const history = useMemo(() => computeFixedVariable(transactions, monthKey), [transactions, monthKey]);
  const insights = useMemo(() => computeInsights(transactions, categories, monthKey, todayISO), [transactions, categories, monthKey, todayISO]);
  const { currentCents, diffCents } = comparePace(pace);
  const thisMonth = formatMonthLabel(monthKey).split(" ")[0];
  const lastMonth = formatMonthLabel(shiftMonthKey(monthKey, -1)).split(" ")[0];
  return (
    <>
      <InsightsCard insights={insights} />
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        <ChartCard
          title="Dia a dia"
          headline={
            diffCents !== null && (
              <p className={cn("mt-1 text-sm font-semibold", diffCents > 0 ? "text-outflow" : diffCents < 0 ? "text-inflow" : "text-muted")}>
                {diffCents === 0
                  ? `Igual a ${lastMonth} no mesmo dia`
                  : `${formatBRL(Math.abs(diffCents))} ${diffCents > 0 ? "a mais" : "a menos"} que em ${lastMonth}, até o mesmo dia`}
              </p>
            )
          }
          empty={currentCents === 0 && diffCents === null && "Nenhuma saída nestes dois meses."}
          table={{ headers: ["Dia", thisMonth, lastMonth], rows: pace.map((p) => [String(p.day), p.currentCents, p.previousCents]) }}
        >
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={pace} margin={{ top: 8, right: 8 }}>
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
      </div>
    </>
  );
}

function YearChart({ year }: { year: number }) {
  const { transactions } = useFinance();
  const series = useMemo(() => computeAnnualSeries(transactions, year), [transactions, year]);
  return (
    <ChartCard
      title={`Mês a mês em ${year}`}
      subtitle="As entradas contam depois de recebidas. As saídas já incluem os fixos dos meses à frente."
      empty={series.every((p) => p.incomeCents + p.expenseCents === 0) && "Nenhum lançamento neste ano."}
      table={{
        headers: ["Mês", "Entradas", "Saídas", "Sobra"],
        rows: series.map((p) => [p.label, p.incomeCents, p.expenseCents, p.balanceCents]),
      }}
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart barGap={2} data={series} margin={{ top: 8 }}>
          <CartesianGrid vertical={false} stroke={CHART.grid} />
          <XAxis dataKey="label" {...X_AXIS} />
          <YAxis {...Y_AXIS} />
          <Tooltip {...TOOLTIP} />
          <Legend formatter={legendText} />
          <Bar dataKey="incomeCents" name="Entradas" fill={CHART.income} radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
          <Bar dataKey="expenseCents" name="Saídas" fill={CHART.expense} radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}
