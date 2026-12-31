"use client";

import React, { useState } from "react";
import { EQUAL_SPLIT, SplitModePicker, SplitShares, type SplitChoice } from "@/components/groups/SplitShares";
import { PayerNote } from "@/components/groups/PayerNote";
import { useSplitExpense } from "@/components/groups/useSplitExpense";
import { useFinance } from "@/context/FinanceContext";
import { categoryForReceipt } from "@/lib/finance/receipt";
import { expenseShares, membersFromNames, sharesProblem } from "@/lib/finance/splitwise";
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

/** Leva a nota lida para um grupo: o grupo recebe o total, e as saídas de quem pagou também. */
export function ReceiptToGroup({
  title, amountCents, dateISO, canSave, suggestedCategory, notes, initialGroupId, onSaved,
}: Props) {
  const { myContacts, groups: allGroups, categories, createGroup, addGroupMembers } = useFinance();
  const splitExpense = useSplitExpense();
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
  const [split, setSplit] = useState<SplitChoice>(EQUAL_SPLIT);

  const existing = groups.find((g) => g.id === groupId);
  const isAlone = !existing || existing.members.length < 2;
  const newMembers = isAlone ? membersFromNames(names).filter((m) => !m.contact || !myContacts.includes(m.contact)) : [];
  const members = [
    ...(existing?.members ?? [{ id: "mem_eu", name: "Você", isCurrentUser: true }]),
    ...newMembers,
  ];
  const me = members.find((m) => m.isCurrentUser);
  const payer = members.find((m) => m.id === payerId) ?? me ?? members[0];
  const shares = expenseShares(members, amountCents, split);
  const myShareCents = shares.find((s) => s.memberId === me?.id)?.amountCents ?? 0;

  const missing =
    !existing && !newName.trim()
      ? "Dê um nome ao grupo."
      : members.length < 2
        ? "Diga quem mais participa."
        : sharesProblem(shares, amountCents);

  const resetPeople = () => {
    setPayerId("");
    setSplit((choice) => ({ ...EQUAL_SPLIT, mode: choice.mode }));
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
      splitMode: split.mode,
      shares,
    };
    splitExpense(group, expense, { categoryId: categoryForReceipt(categories, "expense", suggestedCategory), notes });
    onSaved();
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
              placeholder="Ana, Bia 11 98888-7777"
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

      <div>
        <SplitModePicker mode={split.mode} onChange={(mode) => setSplit((choice) => ({ ...choice, mode }))} />
        <div className="mt-1 border-b border-dashed border-ink/30">
          <SplitShares
            members={members}
            choice={split}
            onChange={(change) => setSplit((choice) => ({ ...choice, ...change }))}
            shares={shares}
            amountCents={amountCents}
          />
        </div>
      </div>

      <PayerNote payer={payer} amountCents={amountCents} myShareCents={myShareCents} />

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
