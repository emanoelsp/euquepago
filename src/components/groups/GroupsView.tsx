"use client";

import React, { useState } from "react";
import Link from "next/link";
import { HandCoins, Plus, ScanLine, Users } from "lucide-react";
import { GroupSettlement } from "@/components/GroupSettlement";
import { BalanceText } from "@/components/groups/BalanceText";
import { ExpenseDialog } from "@/components/groups/ExpenseDialog";
import { GroupActivity } from "@/components/groups/GroupActivity";
import { GroupPeople } from "@/components/groups/GroupPeople";
import { NewGroupDialog } from "@/components/groups/NewGroupDialog";
import { Avatar } from "@/components/ui/Avatar";
import { Segmented } from "@/components/ui/Segmented";
import { useFinance } from "@/context/FinanceContext";
import { groupTransfers } from "@/lib/finance/settlement";
import { computeGroupSettlement, computeMyPosition, unlaunchedShareCents } from "@/lib/finance/splitwise";
import { cn, formatBRL, getTodayISO } from "@/lib/utils";
import type { SplitGroup } from "@/types/finance";

type Tab = "expenses" | "balances" | "people";

export function GroupsView({ initialGroupId }: { initialGroupId?: string }) {
  const { groups } = useFinance();
  const [groupId, setGroupId] = useState(initialGroupId ?? "");
  const [creating, setCreating] = useState(false);
  const group = groups.find((g) => g.id === groupId) ?? groups[0];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="page-title">Grupos</h1>
        <button onClick={() => setCreating(true)} className="btn-quiet">
          <Plus className="h-4 w-4" /> Novo grupo
        </button>
      </div>

      {groups.length > 1 && (
        <div role="group" aria-label="Escolher grupo" className="-mx-1 flex gap-2 overflow-x-auto p-1">
          {groups.map((g) => {
            const { oweCents, receiveCents } = computeMyPosition([g]);
            return (
              <button
                key={g.id}
                aria-pressed={g.id === group.id}
                onClick={() => setGroupId(g.id)}
                className={cn(
                  "min-w-44 max-w-64 shrink-0 rounded-xl border bg-white px-4 py-2.5 text-left transition-colors duration-100",
                  g.id === group.id ? "border-brand bg-brand-tint" : "border-line hover:bg-surface"
                )}
              >
                <span className="block truncate font-semibold">{g.name}</span>
                <BalanceText netCents={receiveCents - oweCents} className="text-sm" />
              </button>
            );
          })}
        </div>
      )}

      {group ? (
        <GroupDetail key={group.id} group={group} />
      ) : (
        <div className="card py-14 text-center">
          <Users className="mx-auto h-8 w-8 text-brand" aria-hidden="true" />
          <p className="mt-3 font-semibold">Nenhum grupo ainda</p>
          <p className="mx-auto mt-1 max-w-[40ch] text-pretty text-muted">
            Uma viagem, a casa, o churrasco: crie o grupo, lance os gastos e o app diz quem paga quem.
          </p>
          <button onClick={() => setCreating(true)} className="btn-primary mt-5">
            Criar grupo
          </button>
        </div>
      )}

      {creating && (
        <NewGroupDialog
          onClose={() => setCreating(false)}
          onCreated={(id) => {
            setGroupId(id);
            setCreating(false);
          }}
        />
      )}
    </div>
  );
}

function GroupDetail({ group }: { group: SplitGroup }) {
  const { user, transactions, closeGroup, reopenGroup, addVariableTransaction, notify } = useFinance();
  const [tab, setTab] = useState<Tab>(group.plan ? "balances" : "expenses");
  const [adding, setAdding] = useState(false);

  const settlement = computeGroupSettlement(group.members, group.expenses, group.payments);
  const names = new Map(group.members.map((m) => [m.id, m.name]));
  const me = group.members.find((m) => m.isCurrentUser);
  const netCents = me ? settlement.netBalances[me.id] : 0;
  const mine = settlement.transfers.filter((t) => t.fromMemberId === me?.id || t.toMemberId === me?.id);
  const toLaunchCents = unlaunchedShareCents(group, transactions);

  const isOwner = !group.ownerUid || group.ownerUid === user?.uid;
  const unpaid = group.plan ? groupTransfers(group).filter((t) => !t.payment || t.payment.status === "pending").length : 0;

  const close = () => {
    if (!window.confirm(`Fechar o racha ${group.name}? Ninguém lança mais gastos, e cada um vê quanto pagar e a quem.`)) return;
    closeGroup(group.id);
    setTab("balances");
  };

  const launchMyShare = () => {
    addVariableTransaction({
      type: "expense",
      nature: "variable",
      title: `Minha parte: ${group.name}`,
      amountCents: toLaunchCents,
      dateISO: getTodayISO(),
      status: "paid",
      categoryId: "cat_outros",
      groupExpenseRef: { groupId: group.id, groupName: group.name },
    });
    notify({ tone: "success", text: `Sua parte, ${formatBRL(toLaunchCents)}, entrou nas suas saídas.` });
  };

  return (
    <>
      <section aria-labelledby="group-title" className="rounded-2xl bg-ink p-5 text-white sm:p-7">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div className="min-w-0">
            <h2 id="group-title" className="truncate text-lg font-semibold">
              {group.name}
            </h2>
            {!isOwner && <p className="text-sm text-white/80">Criado por {names.get(group.ownerMemberId ?? "") ?? "outra pessoa"}</p>}
            {group.plan && (
              <p className="mt-2 text-sm font-semibold text-paper">
                {unpaid === 0 ? "Racha quitado" : `Racha fechado, ${unpaid === 1 ? "falta 1 pagamento" : `faltam ${unpaid} pagamentos`}`}
              </p>
            )}
            <p className="mt-4 text-white/80">{netCents > 0 ? "Te devem" : netCents < 0 ? "Você deve" : "Suas contas"}</p>
            <p className="display mt-1 text-6xl text-paper sm:text-8xl">
              {netCents === 0 ? "Em dia" : formatBRL(Math.abs(netCents))}
            </p>
          </div>
          <dl className="grid shrink-0 grid-cols-2 gap-6 text-sm sm:gap-10">
            <div>
              <dt className="text-white/80">Total do grupo</dt>
              <dd className="display mt-1 text-3xl">{formatBRL(settlement.totalSpentCents)}</dd>
            </div>
            <div>
              <dt className="text-white/80">Sua parte</dt>
              <dd className="display mt-1 text-3xl">{formatBRL(me ? settlement.consumedByMember[me.id] : 0)}</dd>
            </div>
          </dl>
        </div>
        {mine.length > 0 && (
          <ul className="mt-5 flex flex-wrap gap-x-6 gap-y-2 text-sm">
            {mine.map((t) => (
              <li key={t.fromMemberId + t.toMemberId}>
                {t.toMemberId === me?.id ? `${names.get(t.fromMemberId)} te deve ` : `Você deve a ${names.get(t.toMemberId)} `}
                <span className="font-semibold">{formatBRL(t.amountCents)}</span>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-6 grid grid-cols-2 gap-2 sm:flex">
          {group.plan ? (
            <>
              <button onClick={() => setTab("balances")} className="on-color btn col-span-2 bg-paper text-ink hover:bg-white">
                <HandCoins className="h-4 w-4" /> Ver pagamentos
              </button>
              {isOwner && (
                <button onClick={() => reopenGroup(group.id)} className="on-color btn col-span-2 border border-white/40 hover:bg-ink-soft">
                  Reabrir racha
                </button>
              )}
            </>
          ) : (
            <>
              <button onClick={() => setAdding(true)} className="on-color btn col-span-2 bg-paper text-ink hover:bg-white">
                <Plus className="h-4 w-4" /> Novo gasto
              </button>
              <Link href={`/scanner?grupo=${group.id}`} className="on-color btn border border-white/40 hover:bg-ink-soft">
                <ScanLine className="h-4 w-4" /> Ler nota
              </Link>
              <button onClick={() => setTab("balances")} className="on-color btn border border-white/40 hover:bg-ink-soft">
                <HandCoins className="h-4 w-4" /> Acertar
              </button>
            </>
          )}
        </div>
      </section>

      <Segmented
        label="O que ver do grupo"
        value={tab}
        onChange={setTab}
        className="bg-line/60 sm:max-w-md"
        options={[
          { value: "expenses", label: "Gastos" },
          { value: "balances", label: "Saldos" },
          { value: "people", label: "Pessoas" },
        ]}
      />

      {tab === "expenses" && (
        <>
          {toLaunchCents > 0 && (
            <div className="flex flex-col gap-2 rounded-2xl bg-brand-tint px-5 py-3 text-sm sm:flex-row sm:items-center sm:justify-between">
              <p>{formatBRL(toLaunchCents)} da sua parte ainda não estão nas suas saídas.</p>
              <button
                onClick={launchMyShare}
                className="min-h-11 self-start font-semibold text-brand underline underline-offset-4 sm:self-auto"
              >
                Lançar nas saídas
              </button>
            </div>
          )}
          <GroupActivity group={group} />
        </>
      )}

      {tab === "balances" && (
        <div className="grid items-start gap-6 lg:grid-cols-2">
          <div className="card space-y-4">
            {!group.plan && settlement.transfers.length > 0 && (
              <div className="rounded-xl bg-brand-tint px-4 py-3 text-sm">
                <p>
                  {isOwner
                    ? user
                      ? "Acabaram os gastos? Feche o racha para cada um enviar o comprovante do que deve."
                      : "Acabaram os gastos? Feche o racha e marque cada pagamento quando ele cair."
                    : `Quando ${names.get(group.ownerMemberId ?? "") ?? "quem criou"} fechar o racha, você envia aqui o comprovante do que deve.`}
                </p>
                {isOwner && (
                  <button onClick={close} className="btn-primary mt-3">
                    Fechar racha
                  </button>
                )}
              </div>
            )}
            <GroupSettlement group={group} settlement={settlement} />
          </div>
          <section className="card">
            <h2 className="card-title">Saldo de cada um</h2>
            <ul className="mt-2 divide-y divide-line">
              {group.members.map((m) => {
                const net = settlement.netBalances[m.id];
                return (
                  <li key={m.id} className="flex items-center gap-3 py-2.5">
                    <Avatar name={m.shareName ?? m.name} isMe={m.isCurrentUser} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{m.name}</p>
                      <p className="text-sm text-muted">
                        Pagou {formatBRL(settlement.paidByMember[m.id])}, parte {formatBRL(settlement.consumedByMember[m.id])}
                      </p>
                    </div>
                    <p className={cn("shrink-0 text-right font-semibold", net > 0 ? "text-inflow" : net < 0 ? "text-outflow" : "text-muted")}>
                      {net === 0 ? "Em dia" : `${net > 0 ? "Recebe" : "Deve"} ${formatBRL(Math.abs(net))}`}
                    </p>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
      )}

      {tab === "people" && <GroupPeople group={group} />}

      {adding && <ExpenseDialog group={group} onClose={() => setAdding(false)} />}
    </>
  );
}
