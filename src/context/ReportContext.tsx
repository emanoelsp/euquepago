"use client";

import React, { createContext, useContext, useMemo, useState } from "react";
import { usePathname } from "next/navigation";
import { Download } from "lucide-react";
import { Segmented } from "@/components/ui/Segmented";
import { useFinance } from "@/context/FinanceContext";
import { computeByCategory, computePeriodMetrics, type CategoryBreakdownItem, type PeriodMetrics } from "@/lib/finance/analytics";
import { isValidDateISO } from "@/lib/finance/receipt";
import {
  comparePeriods,
  computeMonthlyAverage,
  monthPeriod,
  transactionsIn,
  yearPeriod,
  type MonthlyAverage,
  type Period,
  type PeriodComparison,
  type ReportMode,
} from "@/lib/finance/reports";
import { downloadCSV, formatDateBR, getTodayISO } from "@/lib/utils";
import type { Transaction } from "@/types/finance";

interface Report {
  scoped: Transaction[];
  metrics: PeriodMetrics;
  comparison: PeriodComparison | null;
  average: MonthlyAverage | null;
  incomeByCategory: CategoryBreakdownItem[];
  expenseByCategory: CategoryBreakdownItem[];
}

const ReportContext = createContext<{ report: Report; mode: ReportMode; chartYear: number } | null>(null);

export function useReport() {
  const value = useContext(ReportContext);
  if (!value) throw new Error("useReport fora de /relatorios");
  return value;
}

const TITLES: Record<string, string> = {
  "/relatorios/categorias": "Por categoria",
  "/relatorios/comparativo": "Comparativo",
};

/** Cabeçalho e período valem para todas as telas de relatório: trocar de tela não perde a escolha. */
export function ReportFrame({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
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
      incomeByCategory: computeByCategory(scoped, categories, "income"),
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
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <h1 className="page-title">{TITLES[pathname] ?? "Relatórios"}</h1>
        <button onClick={handleExportCSV} disabled={!report?.scoped.length} className="btn-quiet">
          <Download className="h-4 w-4" /> Exportar planilha
        </button>
      </div>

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
        <ReportContext.Provider value={{ report, mode, chartYear }}>{children}</ReportContext.Provider>
      ) : (
        <p role="status" className="card py-14 text-center">
          Escolha um período em que a data inicial venha antes da final.
        </p>
      )}
    </div>
  );
}
