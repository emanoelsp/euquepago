"use client";

import React, { useState } from "react";
import { Dialog } from "@/components/ui/Dialog";
import { useFinance } from "@/context/FinanceContext";
import { generateId } from "@/lib/utils";
import type { Card } from "@/types/finance";

const DAYS = Array.from({ length: 31 }, (_, i) => i + 1);

/** Apelido e os dois dias da fatura. O número do cartão nunca é pedido. */
export function CardDialog({ card, onClose, onSaved }: { card?: Card; onClose: () => void; onSaved?: (card: Card) => void }) {
  const { saveCard, removeCard, notify } = useFinance();
  const [name, setName] = useState(card?.name ?? "");
  const [closingDay, setClosingDay] = useState(card?.closingDay ?? 1);
  const [dueDay, setDueDay] = useState(card?.dueDay ?? 10);

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!name.trim()) return;
    const saved: Card = {
      id: card?.id ?? generateId("card"),
      name: name.trim(),
      closingDay,
      dueDay,
      createdAtISO: card?.createdAtISO ?? new Date().toISOString(),
    };
    saveCard(saved);
    onSaved?.(saved);
    onClose();
  };

  return (
    <Dialog title={card ? "Editar cartão" : "Novo cartão"} onClose={onClose}>
      <form onSubmit={save} className="space-y-5">
        <div>
          <label htmlFor="card-name" className="label">
            Apelido do cartão
          </label>
          <input id="card-name" data-autofocus required maxLength={40} placeholder="Roxinho, do mercado" value={name} onChange={(e) => setName(e.target.value)} className="field" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <DaySelect id="card-closing" label="Fecha no dia" value={closingDay} onChange={setClosingDay} />
          <DaySelect id="card-due" label="Vence no dia" value={dueDay} onChange={setDueDay} />
        </div>
        <p className="text-sm text-muted">
          Os dois dias estão na sua fatura. {card ? "A mudança vale pras próximas compras. " : ""}O app nunca pede o número do cartão.
        </p>
        <button type="submit" disabled={!name.trim()} className="btn-primary min-h-14 w-full text-base">
          Salvar cartão
        </button>
        {card && (
          <button
            type="button"
            onClick={() => {
              removeCard(card.id);
              notify({
                tone: "success",
                text: `${card.name} excluído. As compras continuam lançadas.`,
                action: { label: "Desfazer", run: () => saveCard(card) },
              });
              onClose();
            }}
            className="btn w-full text-outflow hover:bg-outflow-tint"
          >
            Excluir cartão
          </button>
        )}
      </form>
    </Dialog>
  );
}

function DaySelect({ id, label, value, onChange }: { id: string; label: string; value: number; onChange: (day: number) => void }) {
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="label">
        {label}
      </label>
      <select id={id} value={value} onChange={(e) => onChange(Number(e.target.value))} className="field">
        {DAYS.map((day) => (
          <option key={day} value={day}>
            {day}
          </option>
        ))}
      </select>
    </div>
  );
}
