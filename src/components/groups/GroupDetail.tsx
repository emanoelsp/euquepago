"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ChevronLeft, Plus, ScanLine } from "lucide-react";
import { GroupSettlement } from "@/components/GroupSettlement";
import { GroupActivity } from "@/components/groups/GroupActivity";
import { GroupPeople } from "@/components/groups/GroupPeople";
import { Avatar } from "@/components/ui/Avatar";
import { Note, NoteLine, NoteTotal } from "@/components/ui/Note";
import { Segmented } from "@/components/ui/Segmented";
import { useFinance } from "@/context/FinanceContext";
import { useQuickEntry } from "@/context/QuickEntryContext";
import { groupTransfers } from "@/lib/finance/settlement";
import { computeGroupSettlement, unlaunchedShareCents } from "@/lib/finance/splitwise";
import { cn, formatBRL, getTodayISO } from "@/lib/utils";
import type { SplitGroup } from "@/types/finance";

type Tab = "expenses" | "balances" | "people";

/** Um grupo por dentro: a nota dele de um lado, os gastos e o acerto do outro. */
export function GroupDetail({ group }: { group: SplitGroup }) {
  const { user, transactions, closeGroup, reopenGroup, addVariableTransaction, notify } = useFinance();
  const [tab, setTab] = useState<Tab>(group.plan ? "balances" : "expenses");
  const openEntry = useQuickEntry();

  const settlement = computeGroupSettlement(group.members, group.expenses, group.payments);
  const names = new Map(group.members.map((m) => [m.id, m.name]));
  const me = group.members.find((m) => m.isCurrentUser);
  const netCents = me ? settlement.netBalances[me.id] : 0;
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
    <div className="space-y-4">
      <Link href="/e-pra-rachar" className="-ml-2 inline-flex min-h-11 items-center gap-1 rounded-xl px-2 font-semibold text-brand hover:bg-brand-tint">
        <ChevronLeft className="h-5 w-5" /> Todos os grupos
      </Link>
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[2fr_3fr]">
      <div className="space-y-4 lg:sticky lg:top-8">
        <Note aria-labelledby="group-title">
          <h1 id="group-title" className="display break-words text-4xl">
            {group.name}
          </h1>
          {!isOwner && <p className="mt-1 text-sm text-muted">Criado por {names.get(group.ownerMemberId ?? "") ?? "outra pessoa"}</p>}
          {group.plan && (
            <p className="chip mt-2 self-start bg-paper text-ink">
              {unpaid === 0 ? "Racha quitado" : `Racha fechado, ${unpaid === 1 ? "falta 1 pagamento" : `faltam ${unpaid} pagamentos`}`}
            </p>
          )}
          <dl className="mt-3">
            <NoteLine label="Total do grupo" value={formatBRL(settlement.totalSpentCents)} />
            <NoteLine label="Sua parte" value={formatBRL(me ? settlement.consumedByMember[me.id] : 0)} />
            <NoteTotal
              label={netCents > 0 ? "Te devem" : netCents < 0 ? "Você deve" : "Suas contas"}
              value={netCents === 0 ? "Em dia" : formatBRL(Math.abs(netCents))}
              className={netCents < 0 ? "text-outflow" : undefined}
            />
          </dl>
        </Note>
        {group.plan ? (
          isOwner && (
            <button onClick={() => reopenGroup(group.id)} className="btn-quiet w-full">
              Reabrir racha
            </button>
          )
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <button onClick={() => openEntry({ split: true, groupId: group.id })} className="btn min-h-14 whitespace-nowrap bg-paper px-2 text-base text-ink hover:bg-ink hover:text-white">
              <Plus className="h-5 w-5" /> Novo gasto
            </button>
            <Link href={`/scanner?grupo=${group.id}`} className="btn-quiet min-h-14">
              <ScanLine className="h-4 w-4" /> Ler nota
            </Link>
          </div>
        )}
      </div>

      <div className="min-w-0 space-y-4">
      <Segmented
        label="O que ver do grupo"
        value={tab}
        onChange={setTab}
        className="bg-line/60"
        options={[
          { value: "expenses", label: "Gastos" },
          { value: "balances", label: "Acertar" },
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
        <div className="space-y-6">
          <div className="card space-y-4">
            {!group.plan && settlement.transfers.length > 0 && (
              <div className="rounded-xl bg-brand-tint px-4 py-3 text-sm">
                <p>
                  {isOwner
                    ? user
                      ? "Acabaram os gastos? Feche o racha pra cada um enviar o comprovante do que deve."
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
                    <Avatar name={m.shareName ?? m.name} isMe={m.isCurrentUser} className="max-[359px]:hidden" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{m.name}</p>
                      <p className="text-sm text-muted">
                        <span className="inline-block">Pagou {formatBRL(settlement.paidByMember[m.id])},</span>{" "}
                        <span className="inline-block">parte {formatBRL(settlement.consumedByMember[m.id])}</span>
                      </p>
                    </div>
                    <p className={cn("shrink-0 text-right font-semibold", net > 0 ? "text-inflow" : net < 0 ? "text-outflow" : "text-muted")}>
                      {net === 0 ? (
                        "Em dia"
                      ) : (
                        <>
                          <span className="block text-xs font-medium text-muted">{net > 0 ? "Recebe" : "Deve"}</span>
                          {formatBRL(Math.abs(net))}
                        </>
                      )}
                    </p>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
      )}

      {tab === "people" && <GroupPeople group={group} />}

      </div>
      </div>
    </div>
  );
}
