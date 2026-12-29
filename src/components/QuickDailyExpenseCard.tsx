"use client";

import React, { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { useFinance } from "@/context/FinanceContext";
import { formatBRL, formatDateBR, getTodayISO, parseBRLInputToCents } from "@/lib/utils";
import type { Transaction } from "@/types/finance";

interface Props {
  monthKey: string;
  dailyTransactions: Transaction[];
}

export function QuickDailyExpenseCard({ monthKey, dailyTransactions }: Props) {
  const { addVariableTransaction, deleteTransaction } = useFinance();
  const [title, setTitle] = useState("");
  const [valueInput, setValueInput] = useState("");
  const subtotalCents = dailyTransactions.reduce((acc, t) => acc + t.amountCents, 0);
  const amountCents = parseBRLInputToCents(valueInput);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || amountCents <= 0) return;
    const today = getTodayISO();
    addVariableTransaction({
      type: "expense",
      nature: "variable",
      title: title.trim(),
      amountCents,
      dateISO: today.startsWith(monthKey) ? today : `${monthKey}-15`,
      status: "paid",
      categoryId: "cat_diarias",
    });
    setTitle("");
    setValueInput("");
  };

  return (
    <section className="card">
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="card-title">Gastos do dia a dia</h2>
        <p className="text-sm text-muted">{formatBRL(subtotalCents)} no mês</p>
      </div>

      <form onSubmit={handleAdd} className="mt-4 flex gap-2">
        <input
          type="text"
          aria-label="O que foi"
          placeholder="Mercado, gasolina…"
          maxLength={120}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="field min-w-0 flex-1"
        />
        <input
          type="text"
          inputMode="decimal"
          aria-label="Valor em reais"
          placeholder="0,00"
          value={valueInput}
          onChange={(e) => setValueInput(e.target.value)}
          className="field w-24 shrink-0 text-right"
        />
        <button
          type="submit"
          disabled={!title.trim() || amountCents <= 0}
          className="btn-primary w-11 shrink-0 px-0"
          aria-label="Adicionar gasto"
        >
          <Plus className="h-5 w-5" />
        </button>
      </form>

      {dailyTransactions.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted">Anote aqui o café, o mercado, o combustível.</p>
      ) : (
        <ul className="mt-3 max-h-72 divide-y divide-line overflow-y-auto">
          {dailyTransactions.map((tx) => (
            <li key={tx.id} className="flex items-center gap-3 py-1">
              <span className="w-11 shrink-0 text-sm text-muted">{formatDateBR(tx.dateISO).slice(0, 5)}</span>
              <span className="min-w-0 flex-1 truncate">{tx.title}</span>
              <span className="shrink-0 font-semibold">{formatBRL(tx.amountCents)}</span>
              <button onClick={() => deleteTransaction(tx.id)} className="btn-icon" aria-label={`Excluir ${tx.title}`}>
                <Trash2 className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
