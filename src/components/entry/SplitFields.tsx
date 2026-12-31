"use client";

import React from "react";
import Link from "next/link";
import { SplitShares, type SplitChoice } from "@/components/groups/SplitShares";
import { ChoiceChips } from "@/components/ui/ChoiceChips";
import { cn, formatBRL } from "@/lib/utils";
import type { Category, GroupExpense, SplitGroup } from "@/types/finance";

export interface SplitEntry extends SplitChoice {
  groupId: string;
  payerId: string;
  addsMyShare: boolean;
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
  const shareOf = (memberId: string) => shares.find((s) => s.memberId === memberId)?.amountCents ?? 0;
  const me = group?.members.find((m) => m.isCurrentUser);
  const myShareCents = me ? shareOf(me.id) : 0;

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

          {myShareCents > 0 && (
            <div className={cn("rounded-xl bg-surface px-4 pt-1", entry.addsMyShare ? "pb-4" : "pb-1")}>
              <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-medium">
                <input
                  type="checkbox"
                  checked={entry.addsMyShare}
                  onChange={(e) => onChange({ addsMyShare: e.target.checked })}
                  className="h-5 w-5 shrink-0 accent-brand"
                />
                Pôr minha parte, {formatBRL(myShareCents)}, nas minhas saídas
              </label>
              {entry.addsMyShare && (
                <select
                  aria-label="Categoria da minha parte"
                  value={entry.categoryId}
                  onChange={(e) => onChange({ categoryId: e.target.value })}
                  className="field mt-1"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}
        </>
      )}
    </>
  );
}
