"use client";

import React, { useMemo } from "react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { CHART, ChartCard, legendText, TOOLTIP, X_AXIS, Y_AXIS } from "@/components/ui/ChartCard";
import { Figure } from "@/components/ui/Figure";
import { RankedBars } from "@/components/ui/RankedBars";
import { useFinance } from "@/context/FinanceContext";
import { useReport } from "@/context/ReportContext";
import { computeAnnualSeries } from "@/lib/finance/analytics";
import { formatBRL, formatPercent } from "@/lib/utils";

export default function RelatoriosPage() {
  const { transactions } = useFinance();
  const { report, chartYear } = useReport();
  const series = useMemo(() => computeAnnualSeries(transactions, chartYear), [transactions, chartYear]);

  return (
    <>
      <dl className="figures">
        <Figure label="Entradas" value={formatBRL(report.metrics.totalIncomeCents)} className="text-inflow">
          {report.metrics.pendingIncomeCents > 0
            ? `${formatBRL(report.metrics.pendingIncomeCents)} a receber, fora da conta`
            : `${formatBRL(report.metrics.fixedIncomeCents)} fixas`}
        </Figure>
        <Figure label="Saídas" value={formatBRL(report.metrics.totalExpenseCents)} className="text-outflow">
          {formatBRL(report.metrics.fixedExpenseCents)} fixas
        </Figure>
        <Figure
          label={report.metrics.balanceCents < 0 ? "Falta" : "Sobra"}
          value={formatBRL(Math.abs(report.metrics.balanceCents))}
          className={report.metrics.balanceCents < 0 ? "text-outflow" : undefined}
        >
          {report.metrics.totalIncomeCents > 0 && report.metrics.balanceCents >= 0
            ? `${formatPercent(report.metrics.savingsRatePercent)} das entradas`
            : null}
        </Figure>
        <Figure label="Falta pagar" value={formatBRL(report.metrics.pendingExpenseCents)}>
          {formatBRL(report.metrics.paidExpenseCents)} já pagos
        </Figure>
      </dl>

      <ChartCard
        title={`Mês a mês em ${chartYear}`}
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

      <RankedBars
        title="Para onde vai o dinheiro"
        items={report.expenseByCategory.map((c) => ({ ...c, id: c.categoryId }))}
        empty="Nenhuma saída neste período."
      />
    </>
  );
}
