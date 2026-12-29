"use client";

import React, { useState } from "react";
import { Plus, Trash2, Download, Upload, RotateCcw } from "lucide-react";
import { useFinance } from "@/context/FinanceContext";
import { downloadBackup } from "@/lib/backup";
import { formatBRL, generateId, parseBRLInputToCents } from "@/lib/utils";
import type { Category } from "@/types/finance";

export default function ConfiguracoesPage() {
  const {
    categories,
    recurrences,
    transactions,
    groups,
    storageMode,
    notify,
    saveCategory,
    removeCategory,
    importFullBackup,
    resetDemoData,
  } = useFinance();

  const [name, setName] = useState("");
  const [type, setType] = useState<"income" | "expense" | "both">("expense");
  const [color, setColor] = useState("#2563eb");
  const [limitInput, setLimitInput] = useState("");

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const limitCents = parseBRLInputToCents(limitInput);
    const cat: Category = {
      id: generateId("cat"),
      name: name.trim(),
      type,
      color,
      monthlyLimitCents: limitCents > 0 ? limitCents : undefined,
    };
    await saveCategory(cat);
    setName("");
    setLimitInput("");
  };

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
      <div>
        <h1 className="page-title">Ajustes</h1>
        <p className="mt-2 text-sm text-muted">
          Categorias com limite mensal e cópia dos seus dados
        </p>
      </div>

      {/* Categorias e Tetos */}
      <div className="card space-y-4">
        <h2 className="card-title">Categorias e limites mensais</h2>

        <form onSubmit={handleAddCategory} className="grid grid-cols-1 sm:grid-cols-5 gap-2">
          <input
            type="text"
            required
            aria-label="Nome da categoria"
            placeholder="Nome da categoria"
            maxLength={80}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="sm:col-span-2 field"
          />
          <select
            aria-label="Tipo da categoria"
            value={type}
            onChange={(e) => setType(e.target.value as "income" | "expense" | "both")}
            className="field"
          >
            <option value="expense">Saída</option>
            <option value="income">Entrada</option>
            <option value="both">Ambos</option>
          </select>
          <input
            type="text"
            inputMode="decimal"
            aria-label="Limite mensal"
            placeholder="Limite mensal (opcional)"
            value={limitInput}
            onChange={(e) => setLimitInput(e.target.value)}
            className="field"
          />
          <div className="flex gap-2">
            <input
              type="color"
              aria-label="Cor"
              value={color}
              onChange={(e) => setColor(e.target.value)}
              className="w-11 h-10 rounded-xl border border-line cursor-pointer"
            />
            <button
              type="submit"
              className="btn-primary flex-1"
            >
              <Plus className="w-4 h-4" /> Criar
            </button>
          </div>
        </form>

        <div className="divide-y divide-line">
          {categories.map((cat) => (
            <div key={cat.id} className="py-2.5 flex items-center justify-between text-sm">
              <div className="flex items-center gap-2.5">
                <span className="w-3.5 h-3.5 rounded-full" style={{ backgroundColor: cat.color }} />
                <span className="font-medium text-ink">{cat.name}</span>
                {cat.monthlyLimitCents ? (
                  <span className="text-xs text-muted">
                    Limite: {formatBRL(cat.monthlyLimitCents)}
                  </span>
                ) : null}
              </div>
              <button
                onClick={() => removeCategory(cat.id)}
                aria-label={`Excluir ${cat.name}`}
                className="btn-icon"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Backup e Reset */}
      <div className="card space-y-3">
        <h2 className="card-title">Cópia dos seus dados</h2>
        <div className="flex flex-wrap gap-3">
          <button
            onClick={() => downloadBackup({ categories, recurrences, transactions, groups })}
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
  );
}
