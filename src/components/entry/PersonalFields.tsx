"use client";

import React, { useState } from "react";
import { ChoiceChips } from "@/components/ui/ChoiceChips";
import { Segmented } from "@/components/ui/Segmented";
import { invoiceDueISO, MAX_INSTALLMENTS } from "@/lib/finance/card";
import type { EditScope } from "@/lib/finance/recurrence";
import { splitEquallyCents } from "@/lib/finance/splitwise";
import { formatBRL, formatDateBR } from "@/lib/utils";
import type { Card, Category, Transaction, TransactionType } from "@/types/finance";

export interface PersonalEntry {
  type: TransactionType;
  categoryId: string;
  /** Sem cartão, foi na hora. */
  cardId?: string;
  installments: number;
  repeats: boolean;
  /** `null` = sem prazo para acabar. */
  repeatMonths: number | null;
  isPaid: boolean;
  notes: string;
  scope: EditScope;
}

const NOW = "agora";
const NEW = "novo";
const MAX_REPEAT_MONTHS = 60;
const monthOptions = Array.from({ length: MAX_REPEAT_MONTHS - 1 }, (_, i) => i + 2);

interface Props {
  entry: PersonalEntry;
  onChange: (change: Partial<PersonalEntry>) => void;
  amountCents: number;
  dateISO: string;
  categories: Category[];
  cards: Card[];
  onNewCard: () => void;
  /** Editando: o jeito de pagar e a repetição já foram decididos. */
  transaction?: Transaction;
  canChangeStatus?: boolean;
}

/** O que falta dizer de uma entrada ou saída só da pessoa. */
export function PersonalFields({ entry, onChange, amountCents, dateISO, categories, cards, onNewCard, transaction, canChangeStatus = true }: Props) {
  const [showNotes, setShowNotes] = useState(entry.notes !== "");
  const isIncome = entry.type === "income";
  const card = cards.find((c) => c.id === entry.cardId);

  return (
    <>
      <ChoiceChips
        key={entry.type}
        label="Categoria"
        value={entry.categoryId}
        onChange={(categoryId) => onChange({ categoryId })}
        options={categories.map((c) => ({ value: c.id, label: c.name }))}
      />

      {!transaction && !isIncome && (
        <ChoiceChips
          label="Como pagou"
          value={card?.id ?? NOW}
          onChange={(id) => (id === NEW ? onNewCard() : onChange({ cardId: id === NOW ? undefined : id }))}
          options={[
            { value: NOW, label: "Na hora" },
            ...cards.map((c) => ({ value: c.id, label: c.name })),
            { value: NEW, label: cards.length > 0 ? "Outro cartão" : "Cartão de crédito" },
          ]}
        />
      )}

      {card && !transaction ? (
        <div>
          <label htmlFor="quick-installments" className="label">
            Em quantas vezes
          </label>
          <select
            id="quick-installments"
            value={entry.installments}
            onChange={(e) => onChange({ installments: Number(e.target.value) })}
            className="field"
          >
            {Array.from({ length: MAX_INSTALLMENTS }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>
                {n === 1 ? "1 vez" : `${n} vezes`}
                {amountCents >= n && ` de ${formatBRL(splitEquallyCents(amountCents, Array(n).fill(""))[0].amountCents)}`}
              </option>
            ))}
          </select>
          {dateISO && (
            <p className="mt-1.5 text-sm text-muted">
              {entry.installments > 1 ? "A primeira parcela entra" : "Entra"} na fatura que vence em {formatDateBR(invoiceDueISO(card, dateISO))}.
            </p>
          )}
        </div>
      ) : (
        <>
          {!transaction && (
            <div>
              <p className="label">Repete?</p>
              <Segmented
                label="Repete?"
                value={entry.repeats ? "fixed" : "once"}
                onChange={(value) => onChange({ repeats: value === "fixed" })}
                options={[
                  { value: "once", label: "Só desta vez" },
                  { value: "fixed", label: "Todo mês" },
                ]}
              />
              {entry.repeats && (
                <select
                  aria-label="Até quando repete"
                  value={entry.repeatMonths ?? ""}
                  onChange={(e) => onChange({ repeatMonths: e.target.value ? Number(e.target.value) : null })}
                  className="field mt-2"
                >
                  <option value="">Sem prazo pra acabar</option>
                  {monthOptions.map((n) => (
                    <option key={n} value={n}>
                      Por {n} meses
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}
          {canChangeStatus && (
            <div>
              <p className="label">{isIncome ? "Já recebeu?" : "Já pagou?"}</p>
              <Segmented
                label={isIncome ? "Já recebeu?" : "Já pagou?"}
                value={entry.isPaid ? "paid" : "pending"}
                onChange={(value) => onChange({ isPaid: value === "paid" })}
                options={[
                  { value: "paid", label: isIncome ? "Já recebi" : "Já paguei" },
                  { value: "pending", label: isIncome ? "Falta receber" : "Falta pagar" },
                ]}
              />
            </div>
          )}
        </>
      )}

      {transaction?.recurrenceId && (
        <div>
          <p className="label">Mudar em</p>
          <Segmented
            label="Alcance da alteração"
            value={entry.scope}
            onChange={(scope) => onChange({ scope })}
            options={[
              { value: "single", label: transaction.cardId ? "Só esta parcela" : "Só este mês" },
              { value: "future", label: transaction.cardId ? "Esta e as próximas" : "Este e os próximos" },
            ]}
          />
        </div>
      )}

      {(!card || transaction) &&
        (showNotes ? (
          <div>
            <label htmlFor="quick-notes" className="label">
              Observação
            </label>
            <input id="quick-notes" maxLength={500} value={entry.notes} onChange={(e) => onChange({ notes: e.target.value })} className="field" />
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setShowNotes(true)}
            className="min-h-11 text-sm font-semibold text-brand underline-offset-4 hover:underline"
          >
            Pôr observação
          </button>
        ))}
    </>
  );
}
