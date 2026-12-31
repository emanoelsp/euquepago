"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import { BillList } from "@/components/BillList";
import { InviteList } from "@/components/InviteList";
import { MonthBalance } from "@/components/MonthBalance";
import { Note } from "@/components/ui/Note";
import { TicketButton } from "@/components/ui/TicketButton";
import { useFinance } from "@/context/FinanceContext";
import { useQuickEntry } from "@/context/QuickEntryContext";
import { computePeriodMetrics } from "@/lib/finance/analytics";
import { dueSoon } from "@/lib/finance/bills";
import { computeMyPosition } from "@/lib/finance/splitwise";
import { formatBRL, getCurrentMonthKey, getTodayISO } from "@/lib/utils";

const VISIBLE_BILLS = 3;

export default function InicioPage() {
  const { transactions, cards, groups, invites, storageMode, startEmpty } = useFinance();
  const openEntry = useQuickEntry();
  const monthKey = getCurrentMonthKey();
  const todayISO = getTodayISO();

  const metrics = useMemo(
    () => computePeriodMetrics(transactions.filter((t) => t.competenceMonth === monthKey)),
    [transactions, monthKey]
  );
  const todayCents = useMemo(
    () =>
      transactions
        .filter((t) => t.type === "expense" && (t.purchaseDateISO ?? t.dateISO) === todayISO)
        .reduce((sum, t) => sum + t.amountCents, 0),
    [transactions, todayISO]
  );
  const bills = useMemo(() => dueSoon(transactions, cards, todayISO), [transactions, cards, todayISO]);
  const { receiveCents, oweCents } = useMemo(() => computeMyPosition(groups), [groups]);
  const netCents = receiveCents - oweCents;
  const isSample = storageMode === "local" && transactions.some((t) => t.id.startsWith("tx_seed_"));

  let splitDetail = "Tudo acertado";
  if (groups.length === 0) splitDetail = "Crie o primeiro grupo";
  else if (netCents > 0) splitDetail = `Te devem ${formatBRL(netCents)}`;
  else if (netCents < 0) splitDetail = `Você deve ${formatBRL(-netCents)}`;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {invites.length > 0 && <InviteList />}
      <div className="grid gap-6 xl:grid-cols-[6fr_9fr]">
        <h1 className="sr-only">Início</h1>
        <MonthBalance metrics={metrics} monthKey={monthKey} todayISO={todayISO} />
        <div className="grid grid-cols-2 gap-4 sm:gap-6">
          <TicketButton
            title="Eu que pago"
            detail={todayCents > 0 ? `Hoje, ${formatBRL(todayCents)}` : "Nada lançado hoje"}
            onClick={() => openEntry()}
          />
          <TicketButton title="É pra rachar" detail={splitDetail} torn onClick={() => openEntry({ split: true })} />
        </div>
      </div>

      {bills.length > 0 && (
        <Note aria-labelledby="due-title">
          <div className="flex items-baseline justify-between gap-4">
            <h2 id="due-title" className="card-title">
              Pra pagar agora
            </h2>
            <Link href="/eu-que-pago" className="-my-3 shrink-0 py-3 text-sm font-semibold text-brand underline-offset-4 hover:underline">
              {bills.length > VISIBLE_BILLS ? `Ver as ${bills.length}` : "Contas do mês"}
            </Link>
          </div>
          <div className="mt-2">
            <BillList bills={bills.slice(0, VISIBLE_BILLS)} todayISO={todayISO} />
          </div>
        </Note>
      )}

      {isSample && (
        <div className="flex flex-col gap-x-4 rounded-2xl bg-brand-tint px-5 py-3 text-sm sm:flex-row sm:items-center sm:justify-between">
          <p>Estes são dados de exemplo, pra você conhecer o app.</p>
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
    </div>
  );
}
