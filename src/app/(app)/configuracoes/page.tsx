"use client";

import React, { useState } from "react";
import { ChevronRight, CreditCard, Download, Plus, RotateCcw, Upload } from "lucide-react";
import { CardDialog } from "@/components/CardDialog";
import { CategoryDialog } from "@/components/CategoryDialog";
import { CategoryIcon } from "@/components/ui/CategoryIcon";
import { useFinance } from "@/context/FinanceContext";
import { downloadBackup } from "@/lib/backup";
import { formatBRL } from "@/lib/utils";
import type { Card, Category } from "@/types/finance";

const ROW =
  "-mx-2 flex min-h-14 w-[calc(100%+1rem)] items-center gap-3 rounded-xl px-2 py-1.5 text-left transition-colors duration-100 hover:bg-surface";

export default function ConfiguracoesPage() {
  const { categories, cards, recurrences, transactions, groups, storageMode, notify, importFullBackup, resetDemoData } = useFinance();
  // `null`: fechada; sem item: criando.
  const [categoryDialog, setCategoryDialog] = useState<{ category?: Category } | null>(null);
  const [cardDialog, setCardDialog] = useState<{ card?: Card } | null>(null);

  const handleImportJSON = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const parsed = JSON.parse(reader.result as string);
        if (!Array.isArray(parsed.transactions)) throw new Error("Arquivo inválido");
        await importFullBackup({
          categories: parsed.categories?.length ? parsed.categories : categories,
          recurrences: parsed.recurrences ?? [],
          transactions: parsed.transactions,
          groups: parsed.groups ?? [],
          cards: parsed.cards ?? [],
        });
        notify({ tone: "success", text: "Cópia restaurada." });
      } catch (err) {
        console.error("Erro ao restaurar cópia:", err);
        notify({ tone: "error", text: "Não foi possível restaurar. Confira se é um arquivo salvo por este app." });
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-6">
      <h1 className="page-title">Ajustes</h1>
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
      <section className="card">
        <div className="flex items-center justify-between gap-3">
          <h2 className="card-title">Categorias</h2>
          <button onClick={() => setCategoryDialog({})} className="btn-quiet">
            <Plus className="h-4 w-4" /> Nova
          </button>
        </div>
        <ul className="mt-2 divide-y divide-line">
          {categories.map((category) => (
            <li key={category.id}>
              <button onClick={() => setCategoryDialog({ category })} aria-label={`Editar ${category.name}`} className={ROW}>
                <CategoryIcon categoryId={category.id} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{category.name}</span>
                  <span className="block text-sm text-muted">
                    {category.type === "income" ? "Entrada" : category.monthlyLimitCents ? `Até ${formatBRL(category.monthlyLimitCents)} por mês` : "Sem limite"}
                  </span>
                </span>
                <ChevronRight className="h-5 w-5 shrink-0 text-muted" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      </section>

      <div className="space-y-6">
      <section className="card">
        <div className="flex items-center justify-between gap-3">
          <h2 className="card-title">Cartões</h2>
          <button onClick={() => setCardDialog({})} aria-label="Novo cartão" className="btn-quiet">
            <Plus className="h-4 w-4" /> Novo
          </button>
        </div>
        {cards.length === 0 ? (
          <p className="mt-2 text-sm text-muted">Ponha seu cartão, e cada compra cai na fatura certa, à vista ou parcelada.</p>
        ) : (
          <ul className="mt-2 divide-y divide-line">
            {cards.map((card) => (
              <li key={card.id}>
                <button onClick={() => setCardDialog({ card })} aria-label={`Editar ${card.name}`} className={ROW}>
                  <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface">
                    <CreditCard className="h-5 w-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{card.name}</span>
                    <span className="block text-sm text-muted">
                      Fecha dia {card.closingDay}, vence dia {card.dueDay}
                    </span>
                  </span>
                  <ChevronRight className="h-5 w-5 shrink-0 text-muted" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="card space-y-3">
        <h2 className="card-title">Cópia dos seus dados</h2>
        <div className="flex flex-wrap gap-3">
          <button
            onClick={() => downloadBackup({ categories, recurrences, transactions, groups, cards })}
            className="btn-quiet"
          >
            <Download className="w-4 h-4" /> Baixar cópia
          </button>

          <label className="btn-quiet cursor-pointer">
            <Upload className="w-4 h-4" /> Restaurar cópia
            <input type="file" accept="application/json" onChange={handleImportJSON} className="hidden" />
          </label>

          {storageMode === "local" && <button
            onClick={() => {
              if (window.confirm("Apagar tudo que está neste aparelho e voltar aos dados de exemplo?")) {
                resetDemoData();
              }
            }}
            className="btn text-outflow hover:bg-outflow-tint"
          >
            <RotateCcw className="w-4 h-4" />{" "}
            Voltar aos dados de exemplo
          </button>}
        </div>
      </div>
      </div>
      </div>

      {categoryDialog && <CategoryDialog category={categoryDialog.category} onClose={() => setCategoryDialog(null)} />}
      {cardDialog && <CardDialog card={cardDialog.card} onClose={() => setCardDialog(null)} />}
    </div>
  );
}
