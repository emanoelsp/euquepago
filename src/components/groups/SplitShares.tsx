import React from "react";
import { Segmented } from "@/components/ui/Segmented";
import { formatAmountInput, formatBRL } from "@/lib/utils";
import type { GroupExpense, GroupMember } from "@/types/finance";

export interface SplitChoice {
  mode: GroupExpense["splitMode"];
  excludedIds: string[];
  exactTexts: Record<string, string>;
}

export const EQUAL_SPLIT: SplitChoice = { mode: "equal", excludedIds: [], exactTexts: {} };

export function SplitModePicker({ mode, onChange }: { mode: SplitChoice["mode"]; onChange: (mode: SplitChoice["mode"]) => void }) {
  return (
    <Segmented
      label="Como divide"
      value={mode}
      onChange={onChange}
      options={[
        { value: "equal", label: "Partes iguais" },
        { value: "exact", label: "Valor de cada um" },
      ]}
    />
  );
}

interface Props {
  members: GroupMember[];
  choice: SplitChoice;
  onChange: (change: Partial<SplitChoice>) => void;
  shares: GroupExpense["shares"];
  amountCents: number;
}

/** A lista de quem divide: marca quem entra ou escreve o valor de cada um. */
export function SplitShares({ members, choice, onChange, shares, amountCents }: Props) {
  const { mode, excludedIds, exactTexts } = choice;
  const leftCents = amountCents - shares.reduce((sum, s) => sum + s.amountCents, 0);

  return (
    <ul className="divide-y divide-dashed divide-ink/30">
      {members.map((m) => {
        const isOut = excludedIds.includes(m.id);
        const text = exactTexts[m.id] ?? "";
        const setText = (value: string) => onChange({ exactTexts: { ...exactTexts, [m.id]: value } });
        return mode === "equal" ? (
          <li key={m.id}>
            <label className="flex min-h-14 cursor-pointer items-center gap-3">
              <input
                type="checkbox"
                checked={!isOut}
                onChange={() => onChange({ excludedIds: isOut ? excludedIds.filter((id) => id !== m.id) : [...excludedIds, m.id] })}
                className="h-5 w-5 shrink-0 accent-ink"
              />
              <span className="min-w-0 flex-1 truncate font-medium">{m.name}</span>
              <span className={isOut ? "text-sm" : "font-semibold"}>
                {isOut ? "Fora desta" : formatBRL(shares.find((s) => s.memberId === m.id)?.amountCents ?? 0)}
              </span>
            </label>
          </li>
        ) : (
          <li key={m.id} className="flex min-h-14 items-center gap-2">
            <label htmlFor={`share-${m.id}`} className="min-w-0 flex-1 truncate font-medium">
              {m.name}
            </label>
            {!text && leftCents > 0 && (
              <button
                type="button"
                onClick={() => setText(formatAmountInput(leftCents))}
                aria-label={`O resto é de ${m.name}`}
                className="min-h-11 shrink-0 px-3 text-sm font-semibold underline underline-offset-4"
              >
                O resto
              </button>
            )}
            <input
              id={`share-${m.id}`}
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
  );
}
