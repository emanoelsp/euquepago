"use client";

import React, { useState } from "react";
import { Dialog } from "@/components/ui/Dialog";
import { useFinance } from "@/context/FinanceContext";

/** Conta aberta pelo celular nasce sem nome, e é ele que os outros veem no racha. */
export function NameDialog({ onClose }: { onClose: () => void }) {
  const { userName, saveUserName } = useFinance();
  const [name, setName] = useState(userName ?? "");
  const [error, setError] = useState<string | null>(null);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const problem = await saveUserName(name.trim());
    setError(problem);
    if (!problem) onClose();
  };

  return (
    <Dialog title="Como chamam você?" onClose={onClose}>
      <form onSubmit={save} className="space-y-4">
        <div>
          <label htmlFor="user-name" className="label">
            Seu nome
          </label>
          <input id="user-name" data-autofocus required maxLength={80} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} className="field" />
        </div>
        {error && (
          <p role="alert" className="text-sm font-medium text-outflow">
            {error}
          </p>
        )}
        <button type="submit" disabled={!name.trim()} className="btn-primary min-h-14 w-full text-base">
          Salvar
        </button>
      </form>
    </Dialog>
  );
}
