"use client";

import React from "react";
import { Bar, BarChart, CartesianGrid, Legend, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { PeriodComparisonCard } from "@/components/PeriodComparisonCard";
import { CHART, ChartCard, legendText, TOOLTIP, X_AXIS, Y_AXIS } from "@/components/ui/ChartCard";
import { useReport } from "@/context/ReportContext";
import { cn, formatBRL } from "@/lib/utils";

export default function ComparativoPage() {
  const { report, mode } = useReport();
  const { comparison } = report;
  const rows = comparison
    ? [
        { label: "Entradas", before: comparison.previous.totalIncomeCents, now: comparison.current.totalIncomeCents },
        { label: "Saídas", before: comparison.previous.totalExpenseCents, now: comparison.current.totalExpenseCents },
        { label: "Sobra", before: comparison.previous.balanceCents, now: comparison.current.balanceCents },
      ]
    : [];

  return (
    <>
      <ChartCard
        title="Antes e agora"
        subtitle={comparison?.isPartial ? "Período em andamento: os dois lados vão até o mesmo ponto." : undefined}
        empty={!comparison && "O gráfico aparece quando houver lançamentos antes deste período."}
        table={{ headers: ["", "Antes", "Agora"], rows: rows.map((r) => [r.label, r.before, r.now]) }}
      >
        <ResponsiveContainer width="100%" height="100%">
          <BarChart barGap={2} data={rows} margin={{ top: 8 }}>
            <CartesianGrid vertical={false} stroke={CHART.grid} />
            <XAxis dataKey="label" {...X_AXIS} />
            <YAxis {...Y_AXIS} />
            <Tooltip {...TOOLTIP} />
            <Legend formatter={legendText} />
            <ReferenceLine y={0} stroke={CHART.context} />
            <Bar dataKey="before" name="Antes" fill={CHART.context} radius={[4, 4, 0, 0]} barSize={24} isAnimationActive={false} />
            <Bar dataKey="now" name="Agora" fill={CHART.main} radius={[4, 4, 0, 0]} barSize={24} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <PeriodComparisonCard comparison={comparison} mode={mode} />

        <section className="card">
          <h2 className="card-title">Média por mês</h2>
          {report.average ? (
            <>
              <p className="mt-1 text-sm text-muted">
                {report.average.months === 1
                  ? "Com base em 1 mês encerrado"
                  : `Com base em ${report.average.months} meses encerrados`}
                {mode === "monthly" ? " antes deste" : ""}
              </p>
              <dl className="mt-3 divide-y divide-line">
                {[
                  { label: "Entradas", cents: report.average.incomeCents },
                  { label: "Saídas", cents: report.average.expenseCents },
                  { label: "Sobra", cents: report.average.balanceCents },
                ].map(({ label, cents }) => (
                  <div key={label} className="flex justify-between gap-3 py-3">
                    <dt className="font-medium">{label}</dt>
                    <dd className={cn("font-semibold", cents < 0 && "text-outflow")}>{formatBRL(cents)}</dd>
                  </div>
                ))}
              </dl>
            </>
          ) : (
            <p className="py-8 text-center text-sm text-muted">A média aparece quando houver um mês encerrado.</p>
          )}
        </section>
      </div>
    </>
  );
}
