"use client";

import React, { createContext, useCallback, useContext, useState } from "react";
import { EntryDialog } from "@/components/entry/EntryDialog";

interface EntryOptions {
  split?: boolean;
  groupId?: string;
  monthKey?: string;
}

type OpenEntry = (options?: EntryOptions) => void;

const QuickEntryContext = createContext<OpenEntry | null>(null);

/** Abre a janela de lançar, de qualquer tela. */
export function useQuickEntry(): OpenEntry {
  const open = useContext(QuickEntryContext);
  if (!open) throw new Error("useQuickEntry deve ser usado dentro de QuickEntryProvider");
  return open;
}

export function QuickEntryProvider({ children }: { children: React.ReactNode }) {
  const [options, setOptions] = useState<EntryOptions | null>(null);
  const openEntry = useCallback<OpenEntry>((next = {}) => setOptions(next), []);

  return (
    <QuickEntryContext.Provider value={openEntry}>
      {children}
      {options && (
        <EntryDialog initialSplit={options.split} initialGroupId={options.groupId} monthKey={options.monthKey} onClose={() => setOptions(null)} />
      )}
    </QuickEntryContext.Provider>
  );
}
