"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ScanLine } from "lucide-react";
import { CardDialog } from "@/components/CardDialog";
import { PersonalFields, type PersonalEntry } from "@/components/entry/PersonalFields";
import { SplitFields, type SplitEntry } from "@/components/entry/SplitFields";
import { NewGroupDialog } from "@/components/groups/NewGroupDialog";
import { useSplitExpense } from "@/components/groups/useSplitExpense";
import { Dialog } from "@/components/ui/Dialog";
import { RachaToggle } from "@/components/ui/RachaToggle";
import { ReceiptAmount } from "@/components/ui/ReceiptAmount";
import { Segmented } from "@/components/ui/Segmented";
import { useFinance } from "@/context/FinanceContext";
import { isValidDateISO } from "@/lib/finance/receipt";
import { withDay } from "@/lib/finance/recurrence";
import { expenseShares } from "@/lib/finance/splitwise";
import { formatAmountInput, formatBRL, formatDateBR, generateId, getTodayISO, parseBRLInputToCents } from "@/lib/utils";
import type { Transaction, TransactionType } from "@/types/finance";

const DEFAULT_CATEGORY: Record<TransactionType, string> = { expense: "cat_diarias", income: "cat_salario" };

interface Props {
  initialSplit?: boolean;
  initialGroupId?: string;
  /** Mês que a pessoa está vendo: o lançamento novo já nasce nele. */
  monthKey?: string;
  /** Com um lançamento, a janela edita em vez de criar. */
  transaction?: Transaction;
  onClose: () => void;
  onDelete?: () => void;
}

/** Tudo que se lança no app, em uma janela só: entrada, saída, fixo, cartão e racha. */
export function EntryDialog({ initialSplit = false, initialGroupId, monthKey, transaction, onClose, onDelete }: Props) {
  const {
    categories, cards, groups: allGroups, addVariableTransaction, addFixedTransactionSeries, addCardPurchase, updateTransaction,
    deleteTransaction, notify,
  } = useFinance();
  const splitExpense = useSplitExpense();
  const todayISO = getTodayISO();
  const groups = allGroups.filter((g) => !g.plan);

  const [isSplit, setIsSplit] = useState(initialSplit);
  const [amountText, setAmountText] = useState(transaction ? formatAmountInput(transaction.amountCents) : "");
  const [title, setTitle] = useState(transaction?.title ?? "");
  const [dateISO, setDateISO] = useState(() => {
    if (transaction) return transaction.dateISO;
    return monthKey && !todayISO.startsWith(monthKey) ? withDay(`${monthKey}-01`, Number(todayISO.slice(8))) : todayISO;
  });
  // Sem resposta, vale o provável: o que vence depois de hoje ainda não foi pago.
  const [paidAnswer, setPaidAnswer] = useState(transaction && transaction.status === "paid");
  const [personal, setPersonal] = useState<Omit<PersonalEntry, "isPaid">>({
    type: transaction?.type ?? "expense",
    categoryId: transaction?.categoryId ?? DEFAULT_CATEGORY.expense,
    installments: 1,
    repeats: false,
    repeatMonths: null,
    notes: transaction?.notes ?? "",
    scope: "single",
  });
  const [split, setSplit] = useState<SplitEntry>({
    groupId: initialGroupId ?? groups[0]?.id ?? "",
    payerId: "",
    mode: "equal",
    excludedIds: [],
    exactTexts: {},
    addsMyShare: true,
    categoryId: "cat_outros",
  });
  const [creating, setCreating] = useState<"card" | "group" | null>(null);

  const { type } = personal;
  const options = categories.filter((c) => c.type === "both" || c.type === (isSplit ? "expense" : type));
  const idOf = (categoryId: string) => options.find((c) => c.id === categoryId)?.id ?? options[0]?.id ?? "cat_outros";
  const amountCents = parseBRLInputToCents(amountText);
  const card = type === "expense" ? cards.find((c) => c.id === personal.cardId) : undefined;
  const isPaid = paidAnswer ?? dateISO <= todayISO;

  const group = groups.find((g) => g.id === split.groupId);
  const payerId = group?.members.find((m) => m.id === split.payerId)?.id ?? group?.members.find((m) => m.isCurrentUser)?.id ?? group?.members[0]?.id ?? "";
  const shares = group ? expenseShares(group.members, amountCents, split) : [];
  const leftCents = amountCents - shares.reduce((sum, s) => sum + s.amountCents, 0);

  const missing =
    amountCents <= 0
      ? "Diga quanto foi."
      : !isValidDateISO(dateISO)
        ? "Escolha a data."
        : !isSplit
          ? null
          : !group
            ? "Escolha com quem."
            : group.members.length < 2
              ? "Falta quem divide a conta."
              : shares.length === 0
                ? "Marque quem divide a conta."
                : leftCents > 0
                  ? `Faltam ${formatBRL(leftCents)} pra fechar a conta.`
                  : leftCents < 0
                    ? `As partes passaram ${formatBRL(-leftCents)} do total.`
                    : null;

  const changePersonal = ({ isPaid: answer, ...change }: Partial<PersonalEntry>) => {
    if (answer !== undefined) setPaidAnswer(answer);
    setPersonal((entry) => ({ ...entry, ...change }));
  };

  const savePersonal = () => {
    const categoryId = idOf(personal.categoryId);
    const name = title.trim() || (options.find((c) => c.id === categoryId)?.name ?? (type === "income" ? "Entrada" : "Saída"));
    const status = isPaid ? ("paid" as const) : ("pending" as const);
    const shared = { type, title: name, amountCents, categoryId, notes: personal.notes.trim() || undefined };

    if (transaction) {
      updateTransaction({ ...transaction, ...shared, dateISO, status }, personal.scope);
      notify({ tone: "success", text: "Alteração salva." });
    } else if (card) {
      const [first] = addCardPurchase({ card, title: name, amountCents, categoryId, purchaseDateISO: dateISO, installments: personal.installments });
      notify({
        tone: "success",
        text: `${name}, ${formatBRL(amountCents)}, na fatura ${card.name}.`,
        action: { label: "Desfazer", run: () => deleteTransaction(first.id, "future") },
      });
    } else if (personal.repeats) {
      addFixedTransactionSeries({ ...shared, startDateISO: dateISO, repeatMonths: personal.repeatMonths, firstInstallmentStatus: status });
      notify({ tone: "success", text: `${name}, ${formatBRL(amountCents)}, todo mês nas suas ${type === "income" ? "entradas" : "saídas"}.` });
    } else {
      const tx = addVariableTransaction({ ...shared, nature: "variable", dateISO, status });
      notify({
        tone: "success",
        text: `${name}, ${formatBRL(amountCents)}, nas suas ${type === "income" ? "entradas" : "saídas"}.`,
        action: { label: "Desfazer", run: () => deleteTransaction(tx.id) },
      });
    }
  };

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (missing) return;
    if (!isSplit) savePersonal();
    else if (group) {
      splitExpense(
        group,
        {
          id: generateId("gexp"),
          title: title.trim() || `Conta de ${formatDateBR(dateISO).slice(0, 5)}`,
          amountCents,
          dateISO,
          paidByMemberId: payerId,
          splitMode: split.mode,
          shares,
        },
        split.addsMyShare ? idOf(split.categoryId) : undefined
      );
    }
    onClose();
  };

  const dateLabel = card ? "Dia da compra" : personal.repeats && !isSplit ? "Primeiro vencimento" : "Data";

  return (
    <>
      <Dialog title={transaction ? "Editar lançamento" : "Lançar"} onClose={onClose}>
        <form onSubmit={save} className="space-y-4">
          {!transaction && (
            <Link
              href={isSplit ? `/scanner?grupo=${group?.id ?? "novo"}` : "/scanner"}
              onClick={onClose}
              className="btn min-h-12 w-full bg-brand-tint text-base text-brand hover:bg-brand hover:text-white"
            >
              <ScanLine className="h-5 w-5" /> Ler nota
            </Link>
          )}
          {!isSplit && !transaction?.cardId && (
            <Segmented
              label="Entrada ou saída"
              value={type}
              onChange={(next) => changePersonal({ type: next, categoryId: DEFAULT_CATEGORY[next] })}
              options={[
                { value: "income", label: "Entrada", activeClassName: "bg-inflow" },
                { value: "expense", label: "Saída", activeClassName: "bg-outflow" },
              ]}
            />
          )}

          <ReceiptAmount id="quick-amount" autoFocus={!transaction} value={amountText} onChange={setAmountText}>
            {transaction?.cardId ? (
              <p className="mt-3 text-sm">
                Compra de {formatDateBR(transaction.purchaseDateISO ?? dateISO)}, na fatura que vence em {formatDateBR(dateISO)}.
              </p>
            ) : (
              <div className="mt-2 flex items-center justify-between gap-3">
                <label htmlFor="quick-date" className="text-sm font-semibold">
                  {dateLabel}
                </label>
                <input
                  id="quick-date"
                  type="date"
                  required
                  min="2000-01-01"
                  max="2099-12-31"
                  value={dateISO}
                  onChange={(e) => setDateISO(e.target.value)}
                  className="min-h-11 rounded-lg bg-transparent text-right text-base font-semibold"
                />
              </div>
            )}
            {!transaction && type === "expense" && (
              <RachaToggle label="De quem é a conta?" isSplit={isSplit} onChange={setIsSplit} className="mt-2" />
            )}
          </ReceiptAmount>

          <div>
            <label htmlFor="quick-title" className="label">
              O que foi <span className="font-normal text-muted">(se quiser)</span>
            </label>
            <input
              id="quick-title"
              maxLength={120}
              placeholder={isSplit ? "Churrasco, hotel, pizza" : type === "income" ? "Salário, freela, aluguel recebido" : "Mercado, gasolina, café"}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="field"
            />
          </div>

          {isSplit ? (
            <SplitFields
              entry={{ ...split, payerId, categoryId: idOf(split.categoryId) }}
              onChange={(change) => setSplit((entry) => ({ ...entry, ...change }))}
              groups={groups}
              group={group}
              shares={shares}
              leftCents={leftCents}
              categories={options}
              onNewGroup={() => setCreating("group")}
              onLeave={onClose}
            />
          ) : (
            <PersonalFields
              entry={{ ...personal, categoryId: idOf(personal.categoryId), isPaid }}
              onChange={changePersonal}
              amountCents={amountCents}
              dateISO={isValidDateISO(dateISO) ? dateISO : ""}
              categories={options}
              cards={cards}
              onNewCard={() => setCreating("card")}
              transaction={transaction}
            />
          )}

          {onDelete && (
            <button type="button" onClick={onDelete} className="btn w-full text-outflow hover:bg-outflow-tint">
              Excluir lançamento
            </button>
          )}
          <div className="sticky bottom-0 -mx-5 -mb-5 border-t border-line bg-white px-5 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
            <p aria-live="polite" className="text-center text-sm font-medium text-muted">
              {amountCents > 0 && missing && <span className="block pb-2">{missing}</span>}
            </p>
            <button type="submit" disabled={missing !== null} className="btn-primary min-h-14 w-full text-base">
              {transaction ? "Salvar alteração" : `${isSplit ? "Rachar" : "Lançar"} ${formatBRL(amountCents)}`}
            </button>
          </div>
        </form>
      </Dialog>
      {creating === "card" && <CardDialog onClose={() => setCreating(null)} onSaved={(saved) => changePersonal({ cardId: saved.id })} />}
      {creating === "group" && (
        <NewGroupDialog
          onClose={() => setCreating(null)}
          onCreated={(groupId) => {
            setSplit((entry) => ({ ...entry, groupId, payerId: "", excludedIds: [], exactTexts: {} }));
            setCreating(null);
          }}
        />
      )}
    </>
  );
}
