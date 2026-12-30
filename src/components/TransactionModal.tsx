"use client";

import React, { useState } from "react";
import { Dialog } from "@/components/ui/Dialog";
import { Segmented } from "@/components/ui/Segmented";
import { useFinance } from "@/context/FinanceContext";
import { withDay, type EditScope } from "@/lib/finance/recurrence";
import { cn, formatBRL, getTodayISO, parseBRLInputToCents } from "@/lib/utils";
import type { EntryDraft, Transaction, TransactionNature, TransactionType } from "@/types/finance";

interface Props {
  onClose: () => void;
  defaultMonthKey?: string;
  /** Com um lançamento, a janela edita em vez de criar. */
  transaction?: Transaction;
  draft?: EntryDraft;
  onDelete?: () => void;
}

const DEFAULT_CATEGORY: Record<TransactionType, string> = { expense: "cat_diarias", income: "cat_salario" };
const MONTH_OPTIONS = [3, 6, 12, 24];

export function TransactionModal({ onClose, defaultMonthKey, transaction, draft, onDelete }: Props) {
  const { categories, addVariableTransaction, addFixedTransactionSeries, updateTransaction, notify } = useFinance();
  const isEditing = transaction !== undefined;
  const isSeries = Boolean(transaction?.recurrenceId);

  const [type, setType] = useState<TransactionType>(transaction?.type ?? "expense");
  const [nature, setNature] = useState<TransactionNature>(transaction?.nature ?? "variable");
  const [title, setTitle] = useState(transaction?.title ?? draft?.title ?? "");
  const [amountInput, setAmountInput] = useState(
    transaction ? (transaction.amountCents / 100).toFixed(2).replace(".", ",") : (draft?.amountText ?? "")
  );
  const [dateISO, setDateISO] = useState(() => {
    if (transaction) return transaction.dateISO;
    const today = getTodayISO();
    return defaultMonthKey && !today.startsWith(defaultMonthKey)
      ? withDay(`${defaultMonthKey}-01`, Number(today.slice(8)))
      : today;
  });
  const [categoryId, setCategoryId] = useState(transaction?.categoryId ?? DEFAULT_CATEGORY.expense);
  const [isPaid, setIsPaid] = useState(transaction ? transaction.status === "paid" : true);
  const [repeat, setRepeat] = useState<"always" | "months">("always");
  const [repeatMonths, setRepeatMonths] = useState("12");
  const [scope, setScope] = useState<EditScope>("single");
  const [notes, setNotes] = useState(transaction?.notes ?? "");

  const options = categories.filter((c) => c.type === type || c.type === "both");
  const selectedCategoryId = options.find((c) => c.id === categoryId)?.id ?? options[0]?.id ?? "cat_outros";
  const amountCents = parseBRLInputToCents(amountInput);
  const months = Number(repeatMonths);
  const monthsValid = Number.isInteger(months) && months >= 1 && months <= 60;
  const isFixed = nature === "fixed";
  const canSave = title.trim() !== "" && amountCents > 0 && (isEditing || !isFixed || repeat === "always" || monthsValid);

  const changeType = (next: TransactionType) => {
    setType(next);
    setCategoryId(DEFAULT_CATEGORY[next]);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSave) return;
    const shared = {
      type,
      title: title.trim(),
      amountCents,
      categoryId: selectedCategoryId,
      notes: notes.trim() || undefined,
    };
    const status = isPaid ? ("paid" as const) : ("pending" as const);

    if (transaction) {
      updateTransaction({ ...transaction, ...shared, dateISO, status }, scope);
    } else if (isFixed) {
      addFixedTransactionSeries({
        ...shared,
        startDateISO: dateISO,
        repeatMonths: repeat === "always" ? null : months,
        firstInstallmentStatus: status,
      });
    } else {
      addVariableTransaction({ ...shared, nature: "variable", dateISO, status });
    }
    notify({
      tone: "success",
      text: isEditing ? "Alteração salva." : `${type === "income" ? "Entrada" : "Saída"} de ${formatBRL(amountCents)} lançada.`,
    });
    onClose();
  };

  return (
    <Dialog title={isEditing ? "Editar lançamento" : "Novo lançamento"} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-5">
        <Segmented
          label="Tipo"
          value={type}
          onChange={changeType}
          options={[
            { value: "expense", label: "Saída", activeClassName: "bg-outflow" },
            { value: "income", label: "Entrada", activeClassName: "bg-inflow" },
          ]}
        />

        <div>
          <label htmlFor="tx-amount" className="label">
            Valor
          </label>
          <div className="flex items-center gap-2 border-b-2 border-line pb-1 focus-within:border-brand">
            <span className="text-xl font-semibold text-muted">R$</span>
            <input
              id="tx-amount"
              type="text"
              inputMode="decimal"
              autoComplete="off"
              data-autofocus={isEditing ? undefined : true}
              required
              placeholder="0,00"
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
              className="w-full bg-transparent display text-5xl placeholder:text-muted/60 focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label htmlFor="tx-title" className="label">
            Descrição
          </label>
          <input
            id="tx-title"
            maxLength={120}
            type="text"
            required
            placeholder={type === "income" ? "Salário, freela, aluguel recebido" : "Mercado, creche, cartão"}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="field"
          />
        </div>

        {!isEditing && (
          <fieldset>
            <legend className="label">Repete?</legend>
            <Segmented
              label="Repetição"
              value={nature}
              onChange={setNature}
              options={[
                { value: "variable", label: "Só desta vez" },
                { value: "fixed", label: "Fixo, todo mês" },
              ]}
            />
            {isFixed && (
              <div className="mt-3 space-y-3">
                <RepeatOption checked={repeat === "always"} onSelect={() => setRepeat("always")}>
                  Todos os meses, sem prazo para acabar
                </RepeatOption>
                <RepeatOption checked={repeat === "months"} onSelect={() => setRepeat("months")}>
                  Por uma quantidade de meses
                </RepeatOption>
                {repeat === "months" && (
                  <div className="flex flex-wrap items-center gap-2 pl-8">
                    {MONTH_OPTIONS.map((option) => (
                      <button
                        key={option}
                        type="button"
                        aria-pressed={months === option}
                        aria-label={`${option} meses`}
                        onClick={() => setRepeatMonths(String(option))}
                        className={cn(
                          "h-11 w-11 rounded-xl border text-sm font-semibold transition-colors duration-100",
                          months === option ? "border-brand bg-brand-tint text-brand" : "border-line hover:bg-surface"
                        )}
                      >
                        {option}
                      </button>
                    ))}
                    <input
                      type="number"
                      min={1}
                      max={60}
                      aria-label="Quantidade de meses"
                      value={repeatMonths}
                      onChange={(e) => setRepeatMonths(e.target.value)}
                      className="field w-20"
                    />
                    <span className="text-sm text-muted">meses</span>
                    {!monthsValid && <p className="w-full text-sm text-outflow">Escolha de 1 a 60 meses.</p>}
                  </div>
                )}
              </div>
            )}
          </fieldset>
        )}

        <div className="grid grid-cols-2 gap-3">
          <div className="min-w-0">
            <label htmlFor="tx-date" className="label">
              {isFixed && !isEditing ? "Primeiro vencimento" : "Data"}
            </label>
            <input
              id="tx-date"
              type="date"
              required
              min="2000-01-01"
              max="2099-12-31"
              value={dateISO}
              onChange={(e) => setDateISO(e.target.value)}
              className="field"
            />
          </div>
          <div className="min-w-0">
            <label htmlFor="tx-category" className="label">
              Categoria
            </label>
            <select
              id="tx-category"
              value={selectedCategoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="field"
            >
              {options.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <label className="flex min-h-11 cursor-pointer items-center gap-3 font-medium">
          <input
            type="checkbox"
            checked={isPaid}
            onChange={(e) => setIsPaid(e.target.checked)}
            className="h-5 w-5 accent-brand"
          />
          {type === "income" ? "Já recebi" : "Já paguei"}
        </label>

        <div>
          <label htmlFor="tx-notes" className="label">
            Observação <span className="font-normal text-muted">(opcional)</span>
          </label>
          <input id="tx-notes" type="text" maxLength={500} value={notes} onChange={(e) => setNotes(e.target.value)} className="field" />
        </div>

        {isSeries && (
          <fieldset>
            <legend className="label">Aplicar a alteração em</legend>
            <Segmented
              label="Alcance da alteração"
              value={scope}
              onChange={setScope}
              options={[
                { value: "single", label: "Só este mês" },
                { value: "future", label: "Este e os próximos" },
              ]}
            />
          </fieldset>
        )}

        <button type="submit" disabled={!canSave} className="btn-primary w-full">
          {isEditing ? "Salvar alteração" : type === "income" ? "Lançar entrada" : "Lançar saída"}
        </button>
        {onDelete && (
          <button type="button" onClick={onDelete} className="btn w-full text-outflow hover:bg-outflow-tint">
            Excluir lançamento
          </button>
        )}
      </form>
    </Dialog>
  );
}

function RepeatOption({
  checked,
  onSelect,
  children,
}: {
  checked: boolean;
  onSelect: () => void;
  children: React.ReactNode;
}) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3">
      <input type="radio" name="tx-repeat" checked={checked} onChange={onSelect} className="h-5 w-5 accent-brand" />
      {children}
    </label>
  );
}
