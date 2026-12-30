"use client";

import React, { createContext, useCallback, useContext, useState } from "react";
import { ExpenseDialog } from "@/components/groups/ExpenseDialog";
import { QuickEntryDialog } from "@/components/QuickEntryDialog";
import { TransactionModal } from "@/components/TransactionModal";
import { useFinance } from "@/context/FinanceContext";
import type { EntryDraft } from "@/types/finance";

type Open =
  | { kind: "quick"; isSplit: boolean; groupId?: string }
  | { kind: "expense"; draft: EntryDraft }
  | { kind: "split"; groupId: string; draft: EntryDraft };

type OpenEntry = (options?: { split?: boolean; groupId?: string }) => void;

const QuickEntryContext = createContext<OpenEntry | null>(null);

/** Abre o lançamento rápido, de qualquer tela. */
export function useQuickEntry(): OpenEntry {
  const open = useContext(QuickEntryContext);
  if (!open) throw new Error("useQuickEntry deve ser usado dentro de QuickEntryProvider");
  return open;
}

export function QuickEntryProvider({ children }: { children: React.ReactNode }) {
  const { groups } = useFinance();
  const [open, setOpen] = useState<Open | null>(null);
  const close = () => setOpen(null);
  const openEntry = useCallback<OpenEntry>(({ split = false, groupId } = {}) => setOpen({ kind: "quick", isSplit: split, groupId }), []);
  const group = open?.kind === "split" ? groups.find((g) => g.id === open.groupId) : undefined;

  return (
    <QuickEntryContext.Provider value={openEntry}>
      {children}
      {open?.kind === "quick" && (
        <QuickEntryDialog
          initialSplit={open.isSplit}
          initialGroupId={open.groupId}
          onClose={close}
          onMoreExpense={(draft) => setOpen({ kind: "expense", draft })}
          onMoreSplit={(groupId, draft) => setOpen({ kind: "split", groupId, draft })}
        />
      )}
      {open?.kind === "expense" && <TransactionModal onClose={close} draft={open.draft} />}
      {group && open?.kind === "split" && <ExpenseDialog group={group} onClose={close} draft={open.draft} />}
    </QuickEntryContext.Provider>
  );
}
