"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ChevronRight, ScanLine, Users } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { BalanceText } from "@/components/groups/BalanceText";
import { Avatar } from "@/components/ui/Avatar";
import { CHART, ChartCard, legendText, TOOLTIP, X_AXIS, Y_AXIS } from "@/components/ui/ChartCard";
import { useFinance } from "@/context/FinanceContext";
import { computePeopleBalances, type PersonBalance } from "@/lib/finance/dashboards";
import { computeGroupSettlement, computeMyPosition } from "@/lib/finance/splitwise";
import { formatBRL } from "@/lib/utils";

export default function VaiProRachaPage() {
  const { groups } = useFinance();
  const [groupId, setGroupId] = useState("");

  const summaries = useMemo(
    () => groups.map((group) => ({ group, summary: computeGroupSettlement(group.members, group.expenses, group.payments) })),
    [groups]
  );
  const people = useMemo(() => computePeopleBalances(groups), [groups]);
  const position = useMemo(() => computeMyPosition(groups), [groups]);

  if (groups.length === 0) {
    return (
      <div className="space-y-6">
        <h1 className="page-title">Vai pro racha</h1>
        <div className="card py-14 text-center">
          <Users className="mx-auto h-8 w-8 text-brand" aria-hidden="true" />
          <p className="mt-3 font-semibold">Nenhum grupo ainda</p>
          <p className="mx-auto mt-1 max-w-[40ch] text-pretty text-muted">
            Crie um grupo para a viagem, a casa ou o churrasco, e os gráficos aparecem aqui.
          </p>
          <Link href="/grupos" className="btn-primary mt-5">
            Criar grupo
          </Link>
        </div>
      </div>
    );
  }

  const netCents = position.receiveCents - position.oweCents;
  const selected = summaries.find(({ group }) => group.id === groupId) ??
    summaries.find(({ group }) => group.expenses.length > 0) ??
    summaries[0];
  const members = selected.group.members.map((m) => ({
    name: m.name,
    paidCents: selected.summary.paidByMember[m.id],
    shareCents: selected.summary.consumedByMember[m.id],
  }));
  // Grupo grande precisa de barra fina para caber no celular.
  const barSize = members.length > 4 ? 10 : 24;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="page-title">Vai pro racha</h1>
        <Link href={`/scanner?grupo=${selected.group.id}`} className="btn-quiet">
          <ScanLine className="h-4 w-4" /> Ler nota
        </Link>
      </div>

      <section aria-label="Seu saldo nos grupos" className="rounded-2xl bg-ink p-5 text-white sm:p-7">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div>
            <p className="font-medium text-white/80">
              {netCents > 0 ? "No total, te devem" : netCents < 0 ? "No total, você deve" : "No total"}
            </p>
            <p className="display mt-2 text-6xl text-paper sm:text-8xl">
              {netCents === 0 ? "Tudo certo" : formatBRL(Math.abs(netCents))}
            </p>
          </div>
          <dl className="grid shrink-0 grid-cols-2 gap-6 text-sm sm:gap-10">
            {[
              { label: "Te devem", cents: position.receiveCents },
              { label: "Você deve", cents: position.oweCents },
            ].map(({ label, cents }) => (
              <div key={label}>
                <dt className="text-white/80">{label}</dt>
                <dd className="display mt-1 text-3xl">{formatBRL(cents)}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <section className="card min-w-0">
          <h2 className="card-title">Seus grupos</h2>
          <ul className="mt-2 divide-y divide-line">
            {summaries.map(({ group, summary }) => {
              const me = group.members.find((m) => m.isCurrentUser);
              return (
                <li key={group.id}>
                  <Link
                    href={`/grupos?grupo=${group.id}`}
                    className="-mx-2 flex min-h-16 items-center gap-3 rounded-xl px-2 py-2 transition-colors duration-100 hover:bg-surface"
                  >
                    <Avatar name={group.name} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{group.name}</span>
                      <span className="block text-sm text-muted">
                        {group.members.length === 1 ? "Só você" : `${group.members.length} pessoas`}, {formatBRL(summary.totalSpentCents)}
                      </span>
                    </span>
                    <BalanceText netCents={me ? summary.netBalances[me.id] : 0} className="max-w-28 shrink-0 text-right text-sm font-semibold sm:max-w-none" />
                    <ChevronRight className="h-5 w-5 shrink-0 text-muted" aria-hidden="true" />
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
        <OpenBalances people={people} />
      </div>

      <ChartCard
        title="Quem pagou e quanto era a parte"
        subtitle="Pagou mais que a parte: tem a receber. Pagou menos: tem a pagar."
        action={
          groups.length > 1 && (
            <select
              aria-label="Grupo do gráfico"
              value={selected.group.id}
              onChange={(e) => setGroupId(e.target.value)}
              className="field sm:w-60"
            >
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          )
        }
        empty={selected.group.expenses.length === 0 && "Este grupo ainda não tem gastos."}
        table={{ headers: ["Pessoa", "Pagou", "Parte"], rows: members.map((m) => [m.name, m.paidCents, m.shareCents]) }}
      >
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={members} barGap={2} margin={{ top: 8 }}>
            <CartesianGrid vertical={false} stroke={CHART.grid} />
            <XAxis dataKey="name" {...X_AXIS} />
            <YAxis {...Y_AXIS} />
            <Tooltip {...TOOLTIP} />
            <Legend formatter={legendText} />
            <Bar dataKey="paidCents" name="Pagou" fill={CHART.main} radius={[4, 4, 0, 0]} barSize={barSize} isAnimationActive={false} />
            <Bar dataKey="shareCents" name="Parte" fill={CHART.second} radius={[4, 4, 0, 0]} barSize={barSize} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>
    </div>
  );
}

/** Barras a partir do meio: para a direita, te devem; para a esquerda, você deve. */
function OpenBalances({ people }: { people: PersonBalance[] }) {
  const largest = Math.max(...people.map((p) => Math.abs(p.netCents)), 1);
  return (
    <section className="card min-w-0">
      <h2 className="card-title">Contas abertas com você</h2>
      {people.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted">Tudo acertado com todo mundo.</p>
      ) : (
        <>
          <div className="mt-3 flex justify-between text-sm text-muted" aria-hidden="true">
            <span>Você deve</span>
            <span>Te devem</span>
          </div>
          <ul className="mt-2 space-y-4">
            {people.map((person) => {
              const owesMe = person.netCents > 0;
              const width = `${(Math.abs(person.netCents) / largest) * 50}%`;
              return (
                <li key={person.key}>
                  <div className="flex justify-between gap-3 text-sm">
                    <span className="min-w-0 truncate">
                      <span className="font-medium">{person.name}</span>{" "}
                      <span className="text-muted">em {person.groupName}</span>
                    </span>
                    <span className="shrink-0 font-semibold">
                      {owesMe ? "Te deve" : "Você deve"} {formatBRL(Math.abs(person.netCents))}
                    </span>
                  </div>
                  <div className="relative mt-1.5 h-4" aria-hidden="true">
                    <div className="absolute inset-y-0 left-1/2 w-px bg-muted/50" />
                    <div
                      className={owesMe ? "absolute inset-y-0 left-1/2 rounded-r" : "absolute inset-y-0 right-1/2 rounded-l"}
                      style={{ width, backgroundColor: owesMe ? CHART.income : CHART.expense }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
