"use client";

import React, { useState } from "react";
import { Dialog } from "@/components/ui/Dialog";
import { Segmented } from "@/components/ui/Segmented";
import { useFinance } from "@/context/FinanceContext";
import { isValidDateISO } from "@/lib/finance/receipt";
import { splitEquallyCents } from "@/lib/finance/splitwise";
import { formatBRL, generateId, getTodayISO, parseBRLInputToCents } from "@/lib/utils";
import type { SplitGroup } from "@/types/finance";

export function ExpenseDialog({ group, onClose }: { group: SplitGroup; onClose: () => void }) {
  const { categories, addGroupExpense, removeGroupExpense, notify } = useFinance();
  const me = group.members.find((m) => m.isCurrentUser);
  const [title, setTitle] = useState("");
  const [amountText, setAmountText] = useState("");
  const [dateISO, setDateISO] = useState(getTodayISO);
  const [payerId, setPayerId] = useState(me?.id ?? group.members[0].id);
  const [splitMode, setSplitMode] = useState<"equal" | "exact">("equal");
  const [excludedIds, setExcludedIds] = useState<string[]>([]);
  const [exactTexts, setExactTexts] = useState<Record<string, string>>({});
  const [addsMyShare, setAddsMyShare] = useState(true);
  const [categoryId, setCategoryId] = useState("cat_outros");

  const amountCents = parseBRLInputToCents(amountText);
  const shares =
    splitMode === "equal"
      ? splitEquallyCents(amountCents, group.members.filter((m) => !excludedIds.includes(m.id)).map((m) => m.id))
      : group.members
          .map((m) => ({ memberId: m.id, amountCents: parseBRLInputToCents(exactTexts[m.id] ?? "") }))
          .filter((s) => s.amountCents > 0);
  const shareOf = (memberId: string) => shares.find((s) => s.memberId === memberId)?.amountCents;
  const myShareCents = me ? (shareOf(me.id) ?? 0) : 0;
  const leftCents = amountCents - shares.reduce((sum, s) => sum + s.amountCents, 0);
  const options = categories.filter((c) => c.type !== "income");

  const missing =
    amountCents <= 0
      ? "Informe o valor."
      : !title.trim()
        ? "Diga o que foi."
        : !isValidDateISO(dateISO)
          ? "Informe a data."
          : shares.length === 0
            ? "Marque quem divide a conta."
            : leftCents !== 0
              ? leftCents > 0
                ? `Faltam ${formatBRL(leftCents)} para fechar a conta.`
                : `As partes passaram ${formatBRL(-leftCents)} do total.`
              : null;

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (missing) return;
    const expense = {
      id: generateId("gexp"),
      title: title.trim(),
      amountCents,
      dateISO,
      paidByMemberId: payerId,
      splitMode,
      shares,
    };
    const includesMyShare = addsMyShare && myShareCents > 0;
    addGroupExpense(
      group,
      expense,
      includesMyShare ? { categoryId: options.find((c) => c.id === categoryId)?.id ?? options[0]?.id ?? "cat_outros" } : undefined
    );
    notify({
      tone: "success",
      text: `${expense.title}, ${formatBRL(amountCents)}, em ${group.name}.${
        includesMyShare ? ` Sua parte, ${formatBRL(myShareCents)}, entrou nas suas saídas.` : ""
      }`,
      action: { label: "Desfazer", run: () => removeGroupExpense(group.id, expense.id) },
    });
    onClose();
  };

  return (
    <Dialog title="Novo gasto" onClose={onClose}>
      <form onSubmit={save} className="space-y-5">
        <div>
          <label htmlFor="expense-amount" className="label">
            Valor (R$)
          </label>
          <input
            id="expense-amount"
            inputMode="decimal"
            placeholder="0,00"
            value={amountText}
            onChange={(e) => setAmountText(e.target.value)}
            className="display w-full rounded-xl border border-line bg-white px-4 py-3 text-5xl placeholder:text-muted/50 focus-visible:border-brand"
          />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="min-w-0 sm:col-span-2">
            <label htmlFor="expense-title" className="label">
              O que foi
            </label>
            <input id="expense-title" maxLength={120} placeholder="Hospedagem, gasolina, mercado" value={title} onChange={(e) => setTitle(e.target.value)} className="field" />
          </div>
          <div className="min-w-0">
            <label htmlFor="expense-payer" className="label">
              Quem pagou
            </label>
            <select id="expense-payer" value={payerId} onChange={(e) => setPayerId(e.target.value)} className="field">
              {group.members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>
          <div className="min-w-0">
            <label htmlFor="expense-date" className="label">
              Data
            </label>
            <input id="expense-date" type="date" value={dateISO} onChange={(e) => setDateISO(e.target.value)} className="field" />
          </div>
        </div>

        <fieldset>
          <legend className="label">Como dividir</legend>
          <Segmented
            label="Como dividir"
            value={splitMode}
            onChange={setSplitMode}
            options={[
              { value: "equal", label: "Partes iguais" },
              { value: "exact", label: "Valor de cada um" },
            ]}
          />
          <ul className="mt-2 divide-y divide-line">
            {group.members.map((m) =>
              splitMode === "equal" ? (
                <li key={m.id}>
                  <label className="flex min-h-12 cursor-pointer items-center gap-3">
                    <input
                      type="checkbox"
                      checked={!excludedIds.includes(m.id)}
                      onChange={() =>
                        setExcludedIds((ids) => (ids.includes(m.id) ? ids.filter((id) => id !== m.id) : [...ids, m.id]))
                      }
                      className="h-5 w-5 shrink-0 accent-brand"
                    />
                    <span className="min-w-0 flex-1 truncate font-medium">{m.name}</span>
                    <span className={excludedIds.includes(m.id) ? "text-sm text-muted" : "font-semibold"}>
                      {excludedIds.includes(m.id) ? "Fora desta" : formatBRL(shareOf(m.id) ?? 0)}
                    </span>
                  </label>
                </li>
              ) : (
                <li key={m.id} className="flex items-center gap-3 py-1.5">
                  <label htmlFor={`expense-share-${m.id}`} className="min-w-0 flex-1 truncate font-medium">
                    {m.name}
                  </label>
                  <input
                    id={`expense-share-${m.id}`}
                    inputMode="decimal"
                    placeholder="0,00"
                    value={exactTexts[m.id] ?? ""}
                    onChange={(e) => setExactTexts((texts) => ({ ...texts, [m.id]: e.target.value }))}
                    className="field max-w-32 text-right"
                  />
                </li>
              )
            )}
          </ul>
        </fieldset>

        {myShareCents > 0 && (
          <div className="rounded-xl bg-surface px-4 py-2">
            <label className="flex min-h-11 cursor-pointer items-center gap-3">
              <input type="checkbox" checked={addsMyShare} onChange={(e) => setAddsMyShare(e.target.checked)} className="h-5 w-5 shrink-0 accent-brand" />
              <span className="text-sm font-medium">Lançar minha parte, {formatBRL(myShareCents)}, nas minhas saídas</span>
            </label>
            {addsMyShare && (
              <div className="pb-2 pl-8">
                <select aria-label="Categoria da minha parte" value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className="field">
                  {options.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        )}

        <div>
          <button type="submit" disabled={missing !== null} className="btn-primary min-h-14 w-full text-base">
            Rachar {formatBRL(amountCents)}
          </button>
          <p aria-live="polite" className="mt-2 min-h-5 text-center text-sm text-muted">
            {missing}
          </p>
        </div>
      </form>
    </Dialog>
  );
}
