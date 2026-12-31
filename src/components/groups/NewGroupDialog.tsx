"use client";

import React, { useState } from "react";
import { Dialog } from "@/components/ui/Dialog";
import { useFinance } from "@/context/FinanceContext";
import { membersFromNames } from "@/lib/finance/splitwise";
import { generateId } from "@/lib/utils";

export function NewGroupDialog({ onClose, onCreated }: { onClose: () => void; onCreated: (groupId: string) => void }) {
  const { user, myContacts, createGroup } = useFinance();
  const [name, setName] = useState("");
  const [people, setPeople] = useState("");

  const create = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const id = generateId("grp");
    createGroup({
      id,
      name: name.trim(),
      createdAtISO: new Date().toISOString(),
      status: "open",
      members: [{ id: "mem_eu", name: "Você", isCurrentUser: true }, ...membersFromNames(people).filter((m) => !m.contact || !myContacts.includes(m.contact))],
      expenses: [],
    });
    onCreated(id);
  };

  return (
    <Dialog title="Novo grupo" onClose={onClose}>
      <form onSubmit={create} className="space-y-4">
        <div>
          <label htmlFor="group-name" className="label">
            Nome do grupo
          </label>
          <input id="group-name" required maxLength={120} placeholder="Viagem pra serra" value={name} onChange={(e) => setName(e.target.value)} className="field" />
        </div>
        <div>
          <label htmlFor="group-people" className="label">
            Quem participa, além de você
          </label>
          <input id="group-people" maxLength={600} placeholder={user ? "Ana, Bia 11 98888-7777" : "Ana, Bia, Carlos"} value={people} onChange={(e) => setPeople(e.target.value)} className="field" />
          <p className="mt-1.5 text-sm text-muted">Separe por vírgula. {user ? "Com celular ou e-mail junto, a pessoa recebe o convite no app." : "Ninguém precisa ter o app."}</p>
        </div>
        <button type="submit" disabled={!name.trim()} className="btn-primary w-full">
          Criar grupo
        </button>
      </form>
    </Dialog>
  );
}
