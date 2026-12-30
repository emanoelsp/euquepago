"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ScanLine } from "lucide-react";
import { CardDialog } from "@/components/CardDialog";
import { NewGroupDialog } from "@/components/groups/NewGroupDialog";
import { useSplitExpense } from "@/components/groups/useSplitExpense";
import { ChoiceChips } from "@/components/ui/ChoiceChips";
import { Dialog } from "@/components/ui/Dialog";
import { RachaToggle } from "@/components/ui/RachaToggle";
import { ReceiptAmount } from "@/components/ui/ReceiptAmount";
import { useFinance } from "@/context/FinanceContext";
import { invoiceDueISO, MAX_INSTALLMENTS } from "@/lib/finance/card";
import { equalExpensePaidByMe, splitEquallyCents } from "@/lib/finance/splitwise";
import { formatBRL, formatDateBR, generateId, getTodayISO, parseBRLInputToCents } from "@/lib/utils";
import type { EntryDraft } from "@/types/finance";

const NOW = "agora";
const NEW = "novo";

interface Props {
  initialSplit: boolean;
  initialGroupId?: string;
  onClose: () => void;
  onMoreExpense: (draft: EntryDraft) => void;
  onMoreSplit: (groupId: string, draft: EntryDraft) => void;
}

/** O lançamento de hoje em uma janela só: valor, de quem é a conta e pronto. */
export function QuickEntryDialog({ initialSplit, initialGroupId, onClose, onMoreExpense, onMoreSplit }: Props) {
  const { categories, cards, groups: allGroups, addVariableTransaction, addCardPurchase, deleteTransaction, notify } = useFinance();
  const splitExpense = useSplitExpense();
  const todayISO = getTodayISO();
  const options = categories.filter((c) => c.type !== "income");
  const groups = allGroups.filter((g) => !g.plan);

  const [isSplit, setIsSplit] = useState(initialSplit);
  const [amountText, setAmountText] = useState("");
  const [title, setTitle] = useState("");
  const [categoryId, setCategoryId] = useState(() => options.find((c) => c.id === "cat_diarias")?.id ?? options[0]?.id ?? "cat_outros");
  const [payWith, setPayWith] = useState(NOW);
  const [installments, setInstallments] = useState(1);
  const [groupId, setGroupId] = useState(initialGroupId ?? groups[0]?.id ?? "");
  const [creating, setCreating] = useState<"card" | "group" | null>(null);

  const amountCents = parseBRLInputToCents(amountText);
  const draft = { title, amountText };
  const card = cards.find((c) => c.id === payWith);
  const group = groups.find((g) => g.id === groupId);
  const expense =
    group &&
    equalExpensePaidByMe(group, {
      id: "",
      title: title.trim() || `Conta de ${formatDateBR(todayISO).slice(0, 5)}`,
      amountCents,
      dateISO: todayISO,
    });
  const canSave = amountCents > 0 && (!isSplit || Boolean(expense));

  const saveExpense = () => {
    const name = title.trim() || (options.find((c) => c.id === categoryId)?.name ?? "Saída");
    if (card) {
      const [first] = addCardPurchase({ card, title: name, amountCents, categoryId, purchaseDateISO: todayISO, installments });
      notify({
        tone: "success",
        text: `${name}, ${formatBRL(amountCents)}, na fatura ${card.name}.`,
        action: { label: "Desfazer", run: () => deleteTransaction(first.id, "future") },
      });
      return;
    }
    const tx = addVariableTransaction({
      type: "expense",
      nature: "variable",
      title: name,
      amountCents,
      dateISO: todayISO,
      status: "paid",
      categoryId,
    });
    notify({
      tone: "success",
      text: `${tx.title}, ${formatBRL(amountCents)}, nas suas saídas.`,
      action: { label: "Desfazer", run: () => deleteTransaction(tx.id) },
    });
  };

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSave) return;
    if (!isSplit) saveExpense();
    else if (group && expense) {
      const ownCategoryId = options.find((c) => c.id === "cat_outros")?.id ?? options[0]?.id ?? "cat_outros";
      splitExpense(group, { ...expense, id: generateId("gexp") }, ownCategoryId);
    }
    onClose();
  };

  return (
    <>
      <Dialog title="Lançar" onClose={onClose}>
        <form onSubmit={save} className="space-y-5">
          <ReceiptAmount id="quick-amount" value={amountText} onChange={setAmountText}>
            <RachaToggle label="De quem é a conta?" isSplit={isSplit} onChange={setIsSplit} className="mt-4" />
          </ReceiptAmount>
          <div>
            <label htmlFor="quick-title" className="label">
              O que foi <span className="font-normal text-muted">(se quiser)</span>
            </label>
            <input
              id="quick-title"
              maxLength={120}
              placeholder={isSplit ? "Churrasco, hotel, pizza" : "Mercado, gasolina, café"}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="field"
            />
          </div>

          {isSplit ? (
            <>
              <ChoiceChips
                label="Com quem"
                value={group?.id ?? ""}
                onChange={(id) => (id === NEW ? setCreating("group") : setGroupId(id))}
                options={[...groups.map((g) => ({ value: g.id, label: g.name })), { value: NEW, label: "Novo grupo" }]}
              />
              {expense ? (
                <p aria-live="polite" className="text-pretty rounded-xl bg-surface px-4 py-3 text-sm">
                  <strong className="block text-base">
                    {formatBRL(expense.shares[0].amountCents)} pra cada, em {expense.shares.length} pessoas
                  </strong>
                  Você pagou tudo hoje. Sua parte entra nas suas saídas.
                </p>
              ) : (
                group && (
                  <p className="rounded-xl bg-surface px-4 py-3 text-sm">
                    Este grupo só tem você.{" "}
                    <Link href={`/e-pra-rachar?grupo=${group.id}`} onClick={onClose} className="font-semibold text-brand underline underline-offset-4">
                      Adicione quem divide a conta
                    </Link>
                  </p>
                )
              )}
            </>
          ) : (
            <>
              <ChoiceChips
                label="Categoria"
                value={categoryId}
                onChange={setCategoryId}
                options={options.map((c) => ({ value: c.id, label: c.name }))}
              />
              <ChoiceChips
                label="Como pagou"
                value={card?.id ?? NOW}
                onChange={(id) => (id === NEW ? setCreating("card") : setPayWith(id))}
                options={[
                  { value: NOW, label: "Na hora" },
                  ...cards.map((c) => ({ value: c.id, label: c.name })),
                  { value: NEW, label: cards.length > 0 ? "Outro cartão" : "Cartão de crédito" },
                ]}
              />
              {card && (
                <div>
                  <label htmlFor="quick-installments" className="label">
                    Em quantas vezes
                  </label>
                  <select id="quick-installments" value={installments} onChange={(e) => setInstallments(Number(e.target.value))} className="field">
                    {Array.from({ length: MAX_INSTALLMENTS }, (_, i) => i + 1).map((n) => (
                      <option key={n} value={n}>
                        {n === 1 ? "1 vez" : `${n} vezes`}
                        {amountCents >= n && ` de ${formatBRL(splitEquallyCents(amountCents, Array(n).fill(""))[0].amountCents)}`}
                      </option>
                    ))}
                  </select>
                  <p className="mt-1.5 text-sm text-muted">
                    {installments > 1 ? "A primeira parcela entra" : "Entra"} na fatura que vence em {formatDateBR(invoiceDueISO(card, todayISO))}.
                  </p>
                </div>
              )}
            </>
          )}

          <div className="sticky bottom-0 -mx-5 border-t border-line bg-white px-5 py-3">
            <button type="submit" disabled={!canSave} className="btn-primary min-h-14 w-full text-base">
              {isSplit ? "Rachar" : "Lançar"} {formatBRL(amountCents)}
            </button>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <Link href={isSplit ? `/scanner?grupo=${group?.id ?? NEW}` : "/scanner"} onClick={onClose} className="btn-quiet">
              <ScanLine className="h-4 w-4" /> Ler nota
            </Link>
            {isSplit ? (
              <button type="button" disabled={!group} onClick={() => group && onMoreSplit(group.id, draft)} className="btn-quiet">
                Outra pessoa ou divisão
              </button>
            ) : (
              <button type="button" onClick={() => onMoreExpense(draft)} className="btn-quiet">
                Entrada, fixo ou outra data
              </button>
            )}
          </div>
        </form>
      </Dialog>
      {creating === "card" && <CardDialog onClose={() => setCreating(null)} onSaved={(saved) => setPayWith(saved.id)} />}
      {creating === "group" && (
        <NewGroupDialog
          onClose={() => setCreating(null)}
          onCreated={(id) => {
            setGroupId(id);
            setCreating(null);
          }}
        />
      )}
    </>
  );
}
