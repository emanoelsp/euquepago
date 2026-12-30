"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ScanLine } from "lucide-react";
import { ChoiceChips } from "@/components/ui/ChoiceChips";
import { Dialog } from "@/components/ui/Dialog";
import { ReceiptAmount } from "@/components/ui/ReceiptAmount";
import { useFinance } from "@/context/FinanceContext";
import { formatBRL, getTodayISO, parseBRLInputToCents } from "@/lib/utils";
import type { EntryDraft } from "@/types/finance";

/** Saída de hoje, já paga, com o mínimo de campos. O resto fica no formulário completo. */
export function QuickExpenseDialog({ onClose, onMore }: { onClose: () => void; onMore: (draft: EntryDraft) => void }) {
  const { categories, addVariableTransaction, deleteTransaction, notify } = useFinance();
  const options = categories.filter((c) => c.type !== "income");
  const [amountText, setAmountText] = useState("");
  const [title, setTitle] = useState("");
  const [categoryId, setCategoryId] = useState(
    () => options.find((c) => c.id === "cat_diarias")?.id ?? options[0]?.id ?? "cat_outros"
  );
  const amountCents = parseBRLInputToCents(amountText);

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (amountCents <= 0) return;
    const tx = addVariableTransaction({
      type: "expense",
      nature: "variable",
      title: title.trim() || (options.find((c) => c.id === categoryId)?.name ?? "Saída"),
      amountCents,
      dateISO: getTodayISO(),
      status: "paid",
      categoryId,
    });
    notify({
      tone: "success",
      text: `${tx.title}, ${formatBRL(amountCents)}, nas suas saídas.`,
      action: { label: "Desfazer", run: () => deleteTransaction(tx.id) },
    });
    onClose();
  };

  return (
    <Dialog title="Eu que pago" onClose={onClose}>
      <form onSubmit={save} className="space-y-5">
        <ReceiptAmount id="quick-amount" value={amountText} onChange={setAmountText} />
        <div>
          <label htmlFor="quick-title" className="label">
            O que foi (se quiser)
          </label>
          <input
            id="quick-title"
            maxLength={120}
            placeholder="Mercado, gasolina, café"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="field"
          />
        </div>
        <ChoiceChips
          label="Categoria"
          value={categoryId}
          onChange={setCategoryId}
          options={options.map((c) => ({ value: c.id, label: c.name }))}
        />
        <button type="submit" disabled={amountCents <= 0} className="btn-primary min-h-14 w-full text-base">
          Lançar {formatBRL(amountCents)}
        </button>
        <div className="grid gap-2 sm:grid-cols-2">
          <Link href="/scanner" className="btn-quiet">
            <ScanLine className="h-4 w-4" /> Ler nota
          </Link>
          <button type="button" onClick={() => onMore({ title, amountText })} className="btn-quiet">
            Entrada, fixo ou outra data
          </button>
        </div>
      </form>
    </Dialog>
  );
}
