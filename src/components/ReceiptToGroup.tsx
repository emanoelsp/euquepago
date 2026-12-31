"use client";

import React, { useState } from "react";
import { useFinance } from "@/context/FinanceContext";
import { categoryForReceipt } from "@/lib/finance/receipt";
import { membersFromNames, splitEquallyCents } from "@/lib/finance/splitwise";
import { formatBRL, generateId } from "@/lib/utils";
import type { SplitGroup } from "@/types/finance";

const NEW_GROUP = "novo";

interface Props {
  title: string;
  amountCents: number;
  dateISO: string;
  canSave: boolean;
  suggestedCategory: string;
  notes?: string;
  initialGroupId?: string;
  onSaved: () => void;
}

/** Leva a nota lida para um grupo: o grupo recebe o total, e as saídas da pessoa recebem só a parte dela. */
export function ReceiptToGroup({
  title, amountCents, dateISO, canSave, suggestedCategory, notes, initialGroupId, onSaved,
}: Props) {
  const { myContacts, groups: allGroups, categories, createGroup, addGroupMembers, addGroupExpense, removeGroupExpense, notify } = useFinance();
  // Racha fechado não recebe gasto.
  const groups = allGroups.filter((g) => !g.plan);
  const [groupId, setGroupId] = useState(
    initialGroupId === NEW_GROUP || groups.some((g) => g.id === initialGroupId)
      ? initialGroupId!
      : (groups[0]?.id ?? NEW_GROUP)
  );
  const [newName, setNewName] = useState("");
  const [names, setNames] = useState("");
  const [payerId, setPayerId] = useState("");
  const [excludedIds, setExcludedIds] = useState<string[]>([]);
  const [addsMyShare, setAddsMyShare] = useState(true);

  const existing = groups.find((g) => g.id === groupId);
  const isAlone = !existing || existing.members.length < 2;
  const newMembers = isAlone ? membersFromNames(names).filter((m) => !m.contact || !myContacts.includes(m.contact)) : [];
  const members = [
    ...(existing?.members ?? [{ id: "mem_eu", name: "Você", isCurrentUser: true }]),
    ...newMembers,
  ];
  const me = members.find((m) => m.isCurrentUser);
  const payer = members.find((m) => m.id === payerId) ?? me ?? members[0];
  const shares = splitEquallyCents(amountCents, members.filter((m) => !excludedIds.includes(m.id)).map((m) => m.id));
  const shareOf = (memberId: string) => shares.find((s) => s.memberId === memberId)?.amountCents;
  const myShareCents = me ? (shareOf(me.id) ?? 0) : 0;

  const missing =
    !existing && !newName.trim()
      ? "Dê um nome ao grupo."
      : members.length < 2
        ? "Diga quem mais participa."
        : shares.length === 0
          ? "Marque quem divide a conta."
          : null;

  const resetPeople = () => {
    setPayerId("");
    setExcludedIds([]);
  };

  const save = () => {
    if (!canSave || missing) return;
    const group: SplitGroup = existing
      ? { ...existing, members }
      : {
          id: generateId("grp"),
          name: newName.trim(),
          createdAtISO: new Date().toISOString(),
          status: "open",
          members,
          expenses: [],
        };
    if (!existing) createGroup(group);
    else if (newMembers.length > 0) addGroupMembers(existing.id, newMembers);
    const expense = {
      id: generateId("gexp"),
      title: title.trim(),
      amountCents,
      dateISO,
      paidByMemberId: payer.id,
      splitMode: "equal" as const,
      shares,
    };
    const includesMyShare = addsMyShare && myShareCents > 0;
    addGroupExpense(
      group,
      expense,
      includesMyShare
        ? { categoryId: categoryForReceipt(categories, "expense", suggestedCategory), notes }
        : undefined
    );
    onSaved();
    notify({
      tone: "success",
      text: includesMyShare
        ? `${formatBRL(amountCents)} em ${group.name}. Sua parte, ${formatBRL(myShareCents)}, entrou nas suas saídas.`
        : `${formatBRL(amountCents)} em ${group.name}.`,
      action: { label: "Desfazer", run: () => removeGroupExpense(group.id, expense.id) },
    });
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="min-w-0">
          <label htmlFor="racha-group" className="label">
            Grupo
          </label>
          <select
            id="racha-group"
            value={groupId}
            onChange={(e) => {
              setGroupId(e.target.value);
              resetPeople();
            }}
            className="field"
          >
            {groups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
            <option value={NEW_GROUP}>Criar grupo novo</option>
          </select>
        </div>
        <div className="min-w-0">
          <label htmlFor="racha-payer" className="label">
            Quem pagou
          </label>
          <select id="racha-payer" value={payer.id} onChange={(e) => setPayerId(e.target.value)} className="field">
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </div>
        {!existing && (
          <div className="min-w-0">
            <label htmlFor="racha-name" className="label">
              Nome do grupo
            </label>
            <input
              id="racha-name"
              maxLength={120}
              placeholder="Churrasco de sábado"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="field"
            />
          </div>
        )}
        {isAlone && (
          <div className="min-w-0">
            <label htmlFor="racha-people" className="label">
              Quem mais participa
            </label>
            <input
              id="racha-people"
              maxLength={600}
              placeholder="Ana, Bia, Carlos"
              value={names}
              onChange={(e) => {
                setNames(e.target.value);
                resetPeople();
              }}
              className="field"
            />
          </div>
        )}
      </div>

      <fieldset>
        <legend className="font-semibold">Quem divide, em partes iguais</legend>
        <ul className="mt-1 divide-y-2 divide-dashed divide-ink/30 border-y-2 border-dashed border-ink/30">
          {members.map((m) => {
            const share = shareOf(m.id);
            return (
              <li key={m.id}>
                <label className="flex min-h-12 cursor-pointer items-center gap-3">
                  <input
                    type="checkbox"
                    checked={share !== undefined}
                    onChange={() =>
                      setExcludedIds((ids) => (ids.includes(m.id) ? ids.filter((id) => id !== m.id) : [...ids, m.id]))
                    }
                    className="h-5 w-5 shrink-0 accent-ink"
                  />
                  <span className="min-w-0 flex-1 truncate font-medium">{m.name}</span>
                  <span className={share === undefined ? "text-sm" : "display text-xl"}>
                    {share === undefined ? "Fora desta" : formatBRL(share)}
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
      </fieldset>

      {myShareCents > 0 && (
        <label className="flex min-h-11 cursor-pointer items-center gap-3">
          <input
            type="checkbox"
            checked={addsMyShare}
            onChange={(e) => setAddsMyShare(e.target.checked)}
            className="h-5 w-5 shrink-0 accent-ink"
          />
          <span className="font-medium">Lançar minha parte, {formatBRL(myShareCents)}, nas minhas saídas</span>
        </label>
      )}

      <div>
        <button
          type="button"
          onClick={save}
          disabled={!canSave || missing !== null}
          className="btn min-h-16 w-full bg-ink text-base text-white hover:bg-ink-soft"
        >
          Rachar {formatBRL(amountCents)}
        </button>
        <p aria-live="polite" className="mt-2 text-center text-sm font-medium">
          {canSave ? missing : "Confira a descrição, o valor e a data acima."}
        </p>
      </div>
    </div>
  );
}
