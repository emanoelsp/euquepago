"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { CreditCard, FileUp, Repeat, Search, SlidersHorizontal, Trash2 } from "lucide-react";
import { CategoryIcon } from "@/components/ui/CategoryIcon";
import { useFinance } from "@/context/FinanceContext";
import { computePeriodMetrics } from "@/lib/finance/analytics";
import { isManagedByGroup } from "@/lib/finance/groupLedger";
import { cn, formatBRL, getCurrentMonthKey } from "@/lib/utils";
import { EntryDialog } from "@/components/entry/EntryDialog";
import { useQuickEntry } from "@/context/QuickEntryContext";
import { Dialog } from "@/components/ui/Dialog";
import { MonthSwitcher } from "@/components/ui/MonthSwitcher";
import { Segmented } from "@/components/ui/Segmented";
import type { Transaction } from "@/types/finance";

type TypeFilter = "all" | "income" | "expense";
type NatureFilter = "all" | "fixed" | "variable";

function formatDay(dateISO: string): string {
  const [y, m, d] = dateISO.split("-").map(Number);
  return new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long" }).format(new Date(y, m - 1, d));
}

export default function LancamentosPage() {
  const { transactions, categories, groups, toggleTransactionStatus, deleteTransaction } = useFinance();
  const [monthKey, setMonthKey] = useState(getCurrentMonthKey);
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("all");
  const [natureFilter, setNatureFilter] = useState<NatureFilter>("all");
  const [search, setSearch] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const openEntry = useQuickEntry();
  const [editing, setEditing] = useState<Transaction | null>(null);
  const [deleting, setDeleting] = useState<Transaction | null>(null);

  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return transactions
      .filter((t) => t.competenceMonth === monthKey)
      .filter((t) => typeFilter === "all" || t.type === typeFilter)
      .filter((t) => natureFilter === "all" || t.nature === natureFilter)
      .filter((t) => !term || t.title.toLowerCase().includes(term))
      .sort((a, b) => b.dateISO.localeCompare(a.dateISO));
  }, [transactions, monthKey, typeFilter, natureFilter, search]);

  const metrics = useMemo(() => computePeriodMetrics(filtered), [filtered]);
  const days = useMemo(() => {
    const byDay = new Map<string, Transaction[]>();
    for (const tx of filtered) byDay.set(tx.dateISO, [...(byDay.get(tx.dateISO) ?? []), tx]);
    return [...byDay];
  }, [filtered]);
  const hasFilters = typeFilter !== "all" || natureFilter !== "all" || search.trim() !== "";

  const requestDelete = (tx: Transaction) => (tx.recurrenceId ? setDeleting(tx) : deleteTransaction(tx.id));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <MonthSwitcher monthKey={monthKey} onChange={setMonthKey} />
        <Link href="/importar" className="btn-quiet">
          <FileUp className="h-4 w-4" /> Importar extrato
        </Link>
      </div>

      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            type="search"
            aria-label="Buscar lançamento"
            placeholder="Buscar"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="field pl-10"
          />
        </div>
        <button
          onClick={() => setShowFilters((v) => !v)}
          aria-expanded={showFilters}
          aria-controls="filters"
          className={cn("btn-quiet shrink-0", (typeFilter !== "all" || natureFilter !== "all") && "border-ink bg-ink text-white hover:bg-ink-soft")}
        >
          <SlidersHorizontal className="h-4 w-4" /> Filtrar
        </button>
      </div>
      <div id="filters" hidden={!showFilters} className={showFilters ? "flex flex-col gap-3 sm:flex-row" : undefined}>
        <Segmented
          label="Tipo"
          value={typeFilter}
          onChange={setTypeFilter}
          className="bg-line/60"
          options={[
            { value: "all", label: "Tudo" },
            { value: "income", label: "Entradas" },
            { value: "expense", label: "Saídas" },
          ]}
        />
        <select
          aria-label="Fixos ou variáveis"
          value={natureFilter}
          onChange={(e) => setNatureFilter(e.target.value as NatureFilter)}
          className="field sm:w-48"
        >
          <option value="all">Fixos e variáveis</option>
          <option value="fixed">Só fixos</option>
          <option value="variable">Só variáveis</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <div className="card py-14 text-center">
          <p className="font-semibold">{hasFilters ? "Nada encontrado com esses filtros" : "Nenhum lançamento neste mês"}</p>
          <button
            onClick={() => {
              if (!hasFilters) return openEntry({ monthKey });
              setSearch("");
              setTypeFilter("all");
              setNatureFilter("all");
            }}
            className="btn-quiet mt-4"
          >
            {hasFilters ? "Limpar filtros" : "Fazer o primeiro lançamento"}
          </button>
        </div>
      ) : (
        <>
          <p className="text-sm text-muted">
            Entradas <strong className="font-semibold text-inflow">{formatBRL(metrics.totalIncomeCents)}</strong>, saídas{" "}
            <strong className="font-semibold text-outflow">{formatBRL(metrics.totalExpenseCents)}</strong>
            {metrics.pendingIncomeCents > 0 && <>. A receber, ainda fora da conta: {formatBRL(metrics.pendingIncomeCents)}</>}
          </p>
          <div className="card space-y-5 px-3 sm:px-5">
            {days.map(([dateISO, items]) => (
              <section key={dateISO}>
                <h2 className="px-2 text-sm font-semibold text-muted first-letter:uppercase">{formatDay(dateISO)}</h2>
                <ul className="mt-1 divide-y divide-line">
                  {items.map((tx) => {
                    const category = catMap.get(tx.categoryId);
                    const isPaid = tx.status === "paid";
                    return (
                      <li key={tx.id} className="flex items-center gap-1 py-1">
                        <button
                          onClick={() => setEditing(tx)}
                          aria-label={`Editar ${tx.title}`}
                          className="flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-xl px-2 text-left transition-colors duration-100 hover:bg-surface"
                        >
                          <CategoryIcon categoryId={tx.categoryId} />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-medium">{tx.title}</span>
                            <span className="flex items-center gap-1.5 text-sm text-muted">
                              <span className="truncate">
                                {category?.name ?? "Sem categoria"}
                                {tx.groupExpenseRef && `, grupo ${tx.groupExpenseRef.groupName}`}
                              </span>
                              {tx.cardId && (
                                <span className="flex shrink-0 items-center gap-1">
                                  <CreditCard className="h-3 w-3" aria-label="No cartão" />
                                  {tx.totalInstallments ? `${tx.installmentIndex} de ${tx.totalInstallments}` : null}
                                </span>
                              )}
                              {tx.nature === "fixed" && (
                                <span className="flex shrink-0 items-center gap-1">
                                  <Repeat className="h-3 w-3" aria-label="Fixo" />
                                  {tx.totalInstallments ? `${tx.installmentIndex} de ${tx.totalInstallments}` : "todo mês"}
                                </span>
                              )}
                            </span>
                          </span>
                        </button>
                        <div className="flex shrink-0 flex-col items-end sm:flex-row sm:items-center sm:gap-3">
                        <span className={cn("pt-1.5 font-semibold sm:pt-0", tx.type === "income" && (isPaid ? "text-inflow" : "text-muted"))}>
                          {tx.type === "income" ? "+ " : "− "}
                          {formatBRL(tx.amountCents)}
                        </span>
                        <button
                          onClick={() => toggleTransactionStatus(tx.id)}
                          disabled={isManagedByGroup(tx, groups)}
                          aria-pressed={isPaid}
                          className="flex min-h-11 min-w-[5.5rem] items-center justify-end sm:justify-center"
                        >
                          <span className={cn("chip", isPaid ? "bg-inflow-tint text-inflow" : "bg-pending-tint text-pending")}>
                            {isPaid ? (tx.type === "income" ? "Recebido" : "Pago") : tx.type === "income" ? "A receber" : "A pagar"}
                          </span>
                        </button>
                        </div>
                        <button
                          onClick={() => requestDelete(tx)}
                          disabled={isManagedByGroup(tx, groups)}
                          className="btn-icon hidden disabled:invisible sm:inline-flex"
                          aria-label={`Excluir ${tx.title}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        </>
      )}

      {editing && (
        <EntryDialog
          transaction={editing}
          onClose={() => setEditing(null)}
          onDelete={() => {
            setEditing(null);
            requestDelete(editing);
          }}
        />
      )}
      {deleting && (
        <Dialog title={`Excluir "${deleting.title}"`} onClose={() => setDeleting(null)}>
          <p className="text-muted">{deleting.cardId ? "Esta compra foi parcelada" : "Este lançamento se repete todo mês"}. O que você quer excluir?</p>
          <div className="mt-5 flex flex-col gap-2">
            <button
              className="btn-quiet"
              onClick={() => {
                deleteTransaction(deleting.id, "single");
                setDeleting(null);
              }}
            >
              {deleting.cardId ? "Só esta parcela" : "Só este mês"}
            </button>
            <button
              className="btn bg-outflow text-white hover:bg-outflow/90"
              onClick={() => {
                deleteTransaction(deleting.id, "future");
                setDeleting(null);
              }}
            >
              {deleting.cardId ? "Esta e as próximas" : "Este e todos os próximos"}
            </button>
          </div>
        </Dialog>
      )}
    </div>
  );
}
