"use client";

import React, { useState } from "react";
import { Dialog } from "@/components/ui/Dialog";
import { Segmented } from "@/components/ui/Segmented";
import { useFinance } from "@/context/FinanceContext";
import { formatAmountInput, generateId, parseBRLInputToCents } from "@/lib/utils";
import type { Category } from "@/types/finance";

export function CategoryDialog({ category, onClose }: { category?: Category; onClose: () => void }) {
  const { saveCategory, removeCategory, notify } = useFinance();
  const [name, setName] = useState(category?.name ?? "");
  const [type, setType] = useState<Category["type"]>(category?.type ?? "expense");
  const [limitText, setLimitText] = useState(formatAmountInput(category?.monthlyLimitCents));

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const limitCents = parseBRLInputToCents(limitText);
    saveCategory({
      id: category?.id ?? generateId("cat"),
      name: name.trim(),
      type,
      color: category?.color ?? "#2563eb",
      monthlyLimitCents: type !== "income" && limitCents > 0 ? limitCents : undefined,
    });
    onClose();
  };

  return (
    <Dialog title={category ? "Editar categoria" : "Nova categoria"} onClose={onClose}>
      <form onSubmit={save} className="space-y-5">
        <div>
          <label htmlFor="category-name" className="label">
            Nome
          </label>
          <input id="category-name" data-autofocus={category ? undefined : true} required maxLength={80} placeholder="Pet, academia, presentes" value={name} onChange={(e) => setName(e.target.value)} className="field" />
        </div>
        <Segmented
          label="Tipo da categoria"
          value={type}
          onChange={setType}
          options={[
            { value: "expense", label: "Saída" },
            { value: "income", label: "Entrada" },
            { value: "both", label: "As duas" },
          ]}
        />
        {type !== "income" && (
          <div>
            <label htmlFor="category-limit" className="label">
              Limite por mês <span className="font-normal text-muted">(se quiser)</span>
            </label>
            <input id="category-limit" inputMode="decimal" autoComplete="off" placeholder="0,00" value={limitText} onChange={(e) => setLimitText(e.target.value)} className="field" />
          </div>
        )}
        <button type="submit" disabled={!name.trim()} className="btn-primary min-h-14 w-full text-base">
          Salvar categoria
        </button>
        {category && (
          <button
            type="button"
            onClick={() => {
              removeCategory(category.id);
              notify({
                tone: "success",
                text: `${category.name} excluída. Os lançamentos continuam.`,
                action: { label: "Desfazer", run: () => saveCategory(category) },
              });
              onClose();
            }}
            className="btn w-full text-outflow hover:bg-outflow-tint"
          >
            Excluir categoria
          </button>
        )}
      </form>
    </Dialog>
  );
}
