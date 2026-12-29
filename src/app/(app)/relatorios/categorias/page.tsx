"use client";

import React, { useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { CHART, ChartCard, TOOLTIP, X_AXIS, Y_AXIS } from "@/components/ui/ChartCard";
import { RankedBars } from "@/components/ui/RankedBars";
import { useFinance } from "@/context/FinanceContext";
import { useReport } from "@/context/ReportContext";
import { computeCategoryYear } from "@/lib/finance/dashboards";
import { formatBRL } from "@/lib/utils";

export default function CategoriasPage() {
  const { transactions, categories } = useFinance();
  const { report, chartYear } = useReport();
  const options = categories.filter((c) => c.type !== "income");
  const [chosenId, setChosenId] = useState("");
  const category =
    options.find((c) => c.id === chosenId) ??
    options.find((c) => c.id === report.expenseByCategory[0]?.categoryId) ??
    options[0];
  const series = useMemo(
    () => (category ? computeCategoryYear(transactions, category.id, chartYear) : []),
    [transactions, category, chartYear]
  );
  const limitCents = category?.monthlyLimitCents;

  return (
    <>
      {category && (
        <ChartCard
          title={`${category.name} em ${chartYear}`}
          subtitle={limitCents ? `Saídas por mês. A linha é o seu limite, ${formatBRL(limitCents)}.` : "Saídas por mês."}
          action={
            <select
              aria-label="Categoria do gráfico"
              value={category.id}
              onChange={(e) => setChosenId(e.target.value)}
              className="field sm:w-60"
            >
              {options.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          }
          empty={series.every((p) => p.cents === 0) && "Nenhuma saída desta categoria neste ano."}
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

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <RankedBars
          title="Para onde vai o dinheiro"
          items={report.expenseByCategory.map((c) => ({ ...c, id: c.categoryId }))}
          empty="Nenhuma saída neste período."
        />
        <RankedBars
          title="De onde vem o dinheiro"
          items={report.incomeByCategory.map((c) => ({ ...c, id: c.categoryId }))}
          empty="Nenhuma entrada neste período."
        />
      </div>
    </>
  );
}
