"use client";

import React, { useMemo, useState } from "react";
import { MonthBalance } from "@/components/MonthBalance";
import { QuickExpenseDialog } from "@/components/QuickExpenseDialog";
import { TransactionModal } from "@/components/TransactionModal";
import { ExpenseDialog } from "@/components/groups/ExpenseDialog";
import { NewGroupDialog } from "@/components/groups/NewGroupDialog";
import { QuickSplitDialog } from "@/components/groups/QuickSplitDialog";
import { TicketButton } from "@/components/ui/TicketButton";
import { useFinance } from "@/context/FinanceContext";
import { computePeriodMetrics } from "@/lib/finance/analytics";
import { computeMyPosition } from "@/lib/finance/splitwise";
import { formatBRL, getCurrentMonthKey, getTodayISO } from "@/lib/utils";
import type { EntryDraft } from "@/types/finance";

type OpenDialog =
  | { kind: "expense" }
  | { kind: "expense-full"; draft: EntryDraft }
  | { kind: "split"; groupId?: string }
  | { kind: "split-full"; groupId: string; draft: EntryDraft }
  | { kind: "new-group" };

export default function InicioPage() {
  const { transactions, groups, storageMode, startEmpty } = useFinance();
  const [open, setOpen] = useState<OpenDialog | null>(null);
  const close = () => setOpen(null);
  const monthKey = getCurrentMonthKey();
  const todayISO = getTodayISO();

  const metrics = useMemo(
    () => computePeriodMetrics(transactions.filter((t) => t.competenceMonth === monthKey)),
    [transactions, monthKey]
  );
  const todayCents = useMemo(
    () => transactions.filter((t) => t.type === "expense" && t.dateISO === todayISO).reduce((sum, t) => sum + t.amountCents, 0),
    [transactions, todayISO]
  );
  const { receiveCents, oweCents } = useMemo(() => computeMyPosition(groups), [groups]);
  const netCents = receiveCents - oweCents;
  const isSample = storageMode === "local" && transactions.some((t) => t.id.startsWith("tx_seed_"));
  const fullGroup = open?.kind === "split-full" ? groups.find((g) => g.id === open.groupId) : undefined;

  let splitDetail = "Tudo acertado";
  if (groups.length === 0) splitDetail = "Crie o primeiro grupo";
  else if (netCents > 0) splitDetail = `Te devem ${formatBRL(netCents)}`;
  else if (netCents < 0) splitDetail = `Você deve ${formatBRL(-netCents)}`;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="grid gap-6 xl:grid-cols-[6fr_9fr]">
        <h1 className="sr-only">Início</h1>
        <MonthBalance metrics={metrics} monthKey={monthKey} todayISO={todayISO} />
        <div className="grid grid-cols-2 gap-4 sm:gap-6">
          <TicketButton
            title="Eu que pago"
            detail={todayCents > 0 ? `Hoje, ${formatBRL(todayCents)}` : "Nada lançado hoje"}
            onClick={() => setOpen({ kind: "expense" })}
          />
          <TicketButton
            title="É pra rachar"
            detail={splitDetail}
            torn
            onClick={() => setOpen(groups.every((g) => g.plan) ? { kind: "new-group" } : { kind: "split" })}
          />
        </div>
      </div>

      {isSample && (
        <div className="flex flex-col gap-x-4 rounded-2xl bg-brand-tint px-5 py-3 text-sm sm:flex-row sm:items-center sm:justify-between">
          <p>Estes são dados de exemplo, para você conhecer o app.</p>
          <button
            onClick={() => {
              if (window.confirm("Apagar tudo que está neste aparelho e começar do zero?")) startEmpty();
            }}
            className="min-h-11 self-start font-semibold text-brand underline underline-offset-4 sm:self-auto"
          >
            Começar com os meus
          </button>
        </div>
      )}

      {open?.kind === "expense" && (
        <QuickExpenseDialog onClose={close} onMore={(draft) => setOpen({ kind: "expense-full", draft })} />
      )}
      {open?.kind === "expense-full" && <TransactionModal onClose={close} draft={open.draft} />}
      {open?.kind === "split" && (
        <QuickSplitDialog
          initialGroupId={open.groupId}
          onClose={close}
          onNewGroup={() => setOpen({ kind: "new-group" })}
          onMore={(groupId, draft) => setOpen({ kind: "split-full", groupId, draft })}
        />
      )}
      {open?.kind === "split-full" && fullGroup && <ExpenseDialog group={fullGroup} onClose={close} draft={open.draft} />}
      {open?.kind === "new-group" && (
        <NewGroupDialog onClose={close} onCreated={(groupId) => setOpen({ kind: "split", groupId })} />
      )}
    </div>
  );
}
