"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ScanLine } from "lucide-react";
import { useSplitExpense } from "@/components/groups/useSplitExpense";
import { ChoiceChips } from "@/components/ui/ChoiceChips";
import { Dialog } from "@/components/ui/Dialog";
import { ReceiptAmount } from "@/components/ui/ReceiptAmount";
import { useFinance } from "@/context/FinanceContext";
import { equalExpensePaidByMe } from "@/lib/finance/splitwise";
import { formatBRL, generateId, getTodayISO, parseBRLInputToCents } from "@/lib/utils";
import type { EntryDraft } from "@/types/finance";

interface Props {
  /** Grupo já marcado ao abrir, como o que acabou de ser criado. */
  initialGroupId?: string;
  onClose: () => void;
  onNewGroup: () => void;
  onMore: (groupId: string, draft: EntryDraft) => void;
}

/** Conta de hoje, paga pela pessoa e dividida por igual. O resto fica no formulário completo. */
export function QuickSplitDialog({ initialGroupId, onClose, onNewGroup, onMore }: Props) {
  const { groups: allGroups, categories } = useFinance();
  const groups = allGroups.filter((g) => !g.plan);
  const splitExpense = useSplitExpense();
  const [groupId, setGroupId] = useState(initialGroupId ?? groups[0]?.id ?? "");
  const [amountText, setAmountText] = useState("");
  const [title, setTitle] = useState("");

  const group = groups.find((g) => g.id === groupId);
  if (!group) return null;

  const amountCents = parseBRLInputToCents(amountText);
  const expense = equalExpensePaidByMe(group, { id: "", title: title.trim(), amountCents, dateISO: getTodayISO() });
  const canSave = expense !== null && amountCents > 0 && expense.title !== "";
  const ownCategoryId = (categories.find((c) => c.id === "cat_outros") ?? categories.find((c) => c.type !== "income"))?.id;

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSave) return;
    splitExpense(group, { ...expense, id: generateId("gexp") }, ownCategoryId ?? "cat_outros");
    onClose();
  };

  return (
    <Dialog title="É pra rachar" onClose={onClose}>
      <form onSubmit={save} className="space-y-5">
        <ReceiptAmount id="split-amount" value={amountText} onChange={setAmountText} />
        <div>
          <label htmlFor="split-title" className="label">
            O que foi
          </label>
          <input
            id="split-title"
            maxLength={120}
            placeholder="Churrasco, hotel, pizza"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="field"
          />
        </div>
        <div>
          <ChoiceChips
            label="Com quem"
            value={group.id}
            onChange={setGroupId}
            options={groups.map((g) => ({ value: g.id, label: g.name }))}
          />
          <button type="button" onClick={onNewGroup} className="mt-1 min-h-11 text-sm font-semibold text-brand underline underline-offset-4">
            Criar outro grupo
          </button>
        </div>

        {!expense ? (
          <p className="rounded-xl bg-surface px-4 py-3 text-sm">
            Este grupo só tem você.{" "}
            <Link href={`/grupos?grupo=${group.id}`} className="font-semibold text-brand underline underline-offset-4">
              Adicione quem divide a conta
            </Link>
          </p>
        ) : (
          <p aria-live="polite" className="text-pretty rounded-xl bg-surface px-4 py-3 text-sm">
            <strong className="block text-base">
              {formatBRL(expense.shares[0].amountCents)} para cada, em {group.members.length} pessoas
            </strong>
            Você pagou tudo hoje. Sua parte entra nas suas saídas.
          </p>
        )}

        <button type="submit" disabled={!canSave} className="btn-primary min-h-14 w-full text-base">
          Rachar {formatBRL(amountCents)}
        </button>
        <div className="grid gap-2 sm:grid-cols-2">
          <Link href={`/scanner?grupo=${group.id}`} className="btn-quiet">
            <ScanLine className="h-4 w-4" /> Ler nota
          </Link>
          <button type="button" onClick={() => onMore(group.id, { title, amountText })} className="btn-quiet">
            Outra pessoa ou divisão
          </button>
        </div>
      </form>
    </Dialog>
  );
}
