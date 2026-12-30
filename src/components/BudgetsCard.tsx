"use client";

import React, { useState } from "react";
import { ChoiceChips } from "@/components/ui/ChoiceChips";
import { Dialog } from "@/components/ui/Dialog";
import { Note } from "@/components/ui/Note";
import { ReceiptAmount } from "@/components/ui/ReceiptAmount";
import { useFinance } from "@/context/FinanceContext";
import type { Budget } from "@/lib/finance/insights";
import { cn, formatAmountInput, formatBRL, parseBRLInputToCents } from "@/lib/utils";
import type { Category } from "@/types/finance";

interface Props {
  budgets: Budget[];
  /** Parte do mês que já passou, de 0 a 1: vira um traço em cada barra. */
  elapsed?: number | null;
}

/** Tocar na barra muda o limite. */
export function BudgetsCard({ budgets, elapsed }: Props) {
  const { categories } = useFinance();
  const [editing, setEditing] = useState<Category | null>(null);
  const withoutLimit = categories.filter((c) => c.type !== "income" && !c.monthlyLimitCents);

  return (
    <Note aria-labelledby="limits-title">
      <h2 id="limits-title" className="card-title">
        Limites
      </h2>
      <p className="mt-1 text-sm text-muted">
        {budgets.length === 0
          ? "Escolha quanto cada categoria pode gastar no mês."
          : `Toque pra mudar o valor.${elapsed ? " O traço é o dia de hoje no mês." : ""}`}
      </p>
      {budgets.length > 0 && (
        <ul className="mt-3 space-y-1">
          {budgets.map(({ category, spentCents, limitCents, usage }) => {
            const left = limitCents - spentCents;
            return (
              <li key={category.id}>
                <button
                  onClick={() => setEditing(category)}
                  aria-label={`${category.name}: ${formatBRL(spentCents)} de ${formatBRL(limitCents)}. Mudar limite`}
                  className="-mx-2 block w-[calc(100%+1rem)] rounded-xl px-2 py-2 text-left transition-colors duration-100 hover:bg-surface"
                >
                  <span className="flex justify-between gap-3">
                    <span className="truncate font-medium">{category.name}</span>
                    <span className={cn("shrink-0 font-semibold", left < 0 && "text-outflow")}>
                      {left < 0 ? `Passou ${formatBRL(-left)}` : left === 0 ? "No limite" : `Cabe ${formatBRL(left)}`}
                    </span>
                  </span>
                  <span className="relative mt-1.5 block h-5 overflow-hidden rounded-md bg-line/60">
                    <span
                      className={cn("block h-full", usage > 1 ? "bg-outflow" : usage >= 0.8 ? "bg-pending-bright" : "bg-ink")}
                      style={{ width: `${Math.min(100, usage * 100)}%` }}
                    />
                    {elapsed && (
                      <span className="absolute inset-y-0 w-0.5 -translate-x-full bg-ink ring-1 ring-white" style={{ left: `${elapsed * 100}%` }} />
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {withoutLimit.length > 0 && (
        <button onClick={() => setEditing(withoutLimit[0])} className="btn-quiet mt-3 self-start">
          Pôr limite em {budgets.length === 0 ? "uma categoria" : "outra categoria"}
        </button>
      )}
      {editing && (
        <LimitDialog category={editing} options={editing.monthlyLimitCents ? [] : withoutLimit} onClose={() => setEditing(null)} />
      )}
    </Note>
  );
}

function LimitDialog({ category, options, onClose }: { category: Category; options: Category[]; onClose: () => void }) {
  const { saveCategory, notify } = useFinance();
  const [chosen, setChosen] = useState(category);
  const [text, setText] = useState(formatAmountInput(category.monthlyLimitCents));
  const cents = parseBRLInputToCents(text);

  const save = (monthlyLimitCents: number | undefined) => {
    saveCategory({ ...chosen, monthlyLimitCents });
    notify({
      tone: "success",
      text: monthlyLimitCents ? `Limite de ${chosen.name}: ${formatBRL(monthlyLimitCents)} por mês.` : `${chosen.name} ficou sem limite.`,
      action: { label: "Desfazer", run: () => saveCategory(chosen) },
    });
    onClose();
  };

  return (
    <Dialog title={options.length > 0 ? "Pôr limite" : category.name} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (cents > 0) save(cents);
        }}
        className="space-y-5"
      >
        <ReceiptAmount id="limit-amount" label="Até quanto por mês?" value={text} onChange={setText} />
        {options.length > 0 && (
          <ChoiceChips
            label="Categoria"
            value={chosen.id}
            onChange={(id) => setChosen(options.find((c) => c.id === id) ?? chosen)}
            options={options.map((c) => ({ value: c.id, label: c.name }))}
          />
        )}
        <button type="submit" disabled={cents <= 0} className="btn-primary min-h-14 w-full text-base">
          Salvar limite
        </button>
        {category.monthlyLimitCents ? (
          <button type="button" onClick={() => save(undefined)} className="btn w-full text-outflow hover:bg-outflow-tint">
            Tirar o limite
          </button>
        ) : null}
      </form>
    </Dialog>
  );
}
