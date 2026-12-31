"use client";

import React from "react";
import Link from "next/link";
import { PayerNote } from "@/components/groups/PayerNote";
import { SplitShares, type SplitChoice } from "@/components/groups/SplitShares";
import { ChoiceChips } from "@/components/ui/ChoiceChips";
import type { Category, GroupExpense, SplitGroup } from "@/types/finance";

export interface SplitEntry extends SplitChoice {
  groupId: string;
  payerId: string;
  /** Vale quando foi a própria pessoa que pagou. */
  categoryId: string;
}

const NEW = "novo";

interface Props {
  entry: SplitEntry;
  onChange: (change: Partial<SplitEntry>) => void;
  groups: SplitGroup[];
  group?: SplitGroup;
  shares: GroupExpense["shares"];
  amountCents: number;
  categories: Category[];
  onNewGroup: () => void;
  onLeave: () => void;
}

/** Com quem, quem pagou e quanto cabe a cada um. */
export function SplitFields({ entry, onChange, groups, group, shares, amountCents, categories, onNewGroup, onLeave }: Props) {
  const me = group?.members.find((m) => m.isCurrentUser);
  const myShareCents = shares.find((s) => s.memberId === me?.id)?.amountCents ?? 0;
  const payer = group?.members.find((m) => m.id === entry.payerId);

  return (
    <>
      <ChoiceChips
        label="Com quem"
        value={group?.id ?? ""}
        onChange={(id) => (id === NEW ? onNewGroup() : onChange({ groupId: id, payerId: "", excludedIds: [], exactTexts: {} }))}
        options={[...groups.map((g) => ({ value: g.id, label: g.name })), { value: NEW, label: "Novo grupo" }]}
      />

      {group && group.members.length < 2 && (
        <p className="rounded-xl bg-surface px-4 py-3 text-sm">
          Este grupo só tem você.{" "}
          <Link href={`/e-pra-rachar?grupo=${group.id}`} onClick={onLeave} className="font-semibold text-brand underline underline-offset-4">
            Ponha quem divide a conta
          </Link>
        </p>
      )}

      {group && group.members.length >= 2 && (
        <>
          <ChoiceChips
            key={group.id}
            label="Quem pagou"
            value={entry.payerId}
            onChange={(payerId) => onChange({ payerId })}
            options={group.members.map((m) => ({ value: m.id, label: m.name }))}
          />

          <div>
            <p className="label mb-0">Quanto cabe a cada um</p>
            <SplitShares members={group.members} choice={entry} onChange={onChange} shares={shares} amountCents={amountCents} />
          </div>

          <div className="space-y-3 rounded-xl bg-surface px-4 py-3">
            {payer && <PayerNote payer={payer} amountCents={amountCents} myShareCents={myShareCents} />}
            {payer?.isCurrentUser && (
              <select
                aria-label="Categoria nas suas saídas"
                value={entry.categoryId}
                onChange={(e) => onChange({ categoryId: e.target.value })}
                className="field"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            )}
          </div>
        </>
      )}
    </>
  );
}
