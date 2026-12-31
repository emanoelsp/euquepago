"use client";

import React from "react";
import Link from "next/link";
import { ChoiceChips } from "@/components/ui/ChoiceChips";
import { Segmented } from "@/components/ui/Segmented";
import { cn, formatAmountInput, formatBRL } from "@/lib/utils";
import type { Category, GroupExpense, SplitGroup } from "@/types/finance";

export interface SplitEntry {
  groupId: string;
  payerId: string;
  mode: GroupExpense["splitMode"];
  excludedIds: string[];
  exactTexts: Record<string, string>;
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
  leftCents: number;
  categories: Category[];
  onNewGroup: () => void;
  onLeave: () => void;
}

/** Com quem, quem pagou e quanto cabe a cada um. */
export function SplitFields({ entry, onChange, groups, group, shares, leftCents, categories, onNewGroup, onLeave }: Props) {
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
            <p className="label">Como divide</p>
            <Segmented
              label="Como divide"
              value={entry.mode}
              onChange={(mode) => onChange({ mode })}
              options={[
                { value: "equal", label: "Partes iguais" },
                { value: "exact", label: "Valor de cada um" },
              ]}
            />
            <ul className="mt-1 divide-y divide-dashed divide-ink/25">
              {group.members.map((m) => {
                const isOut = entry.excludedIds.includes(m.id);
                const text = entry.exactTexts[m.id] ?? "";
                const setText = (value: string) => onChange({ exactTexts: { ...entry.exactTexts, [m.id]: value } });
                return entry.mode === "equal" ? (
                  <li key={m.id}>
                    <label className="flex min-h-14 cursor-pointer items-center gap-3">
                      <input
                        type="checkbox"
                        checked={!isOut}
                        onChange={() =>
                          onChange({ excludedIds: isOut ? entry.excludedIds.filter((id) => id !== m.id) : [...entry.excludedIds, m.id] })
                        }
                        className="h-5 w-5 shrink-0 accent-brand"
                      />
                      <span className="min-w-0 flex-1 truncate font-medium">{m.name}</span>
                      <span className={isOut ? "text-sm text-muted" : "font-semibold"}>{isOut ? "Fora desta" : formatBRL(shareOf(m.id))}</span>
                    </label>
                  </li>
                ) : (
                  <li key={m.id} className="flex min-h-14 items-center gap-2">
                    <label htmlFor={`quick-share-${m.id}`} className="min-w-0 flex-1 truncate font-medium">
                      {m.name}
                    </label>
                    {!text && leftCents > 0 && (
                      <button
                        type="button"
                        onClick={() => setText(formatAmountInput(leftCents))}
                        aria-label={`O resto é de ${m.name}`}
                        className="min-h-11 shrink-0 rounded-xl px-3 text-sm font-semibold text-brand hover:bg-brand-tint"
                      >
                        O resto
                      </button>
                    )}
                    <input
                      id={`quick-share-${m.id}`}
                      inputMode="decimal"
                      autoComplete="off"
                      placeholder="0,00"
                      value={text}
                      onChange={(e) => setText(e.target.value)}
                      className="field max-w-28 text-right font-semibold"
                    />
                  </li>
                );
              })}
            </ul>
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
