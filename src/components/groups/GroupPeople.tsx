"use client";

import React, { useState } from "react";
import { UserPlus } from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { useFinance } from "@/context/FinanceContext";
import { generateId } from "@/lib/utils";
import type { SplitGroup } from "@/types/finance";

export function GroupPeople({ group }: { group: SplitGroup }) {
  const { user, saveGroup, removeGroup } = useFinance();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [pix, setPix] = useState("");

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    saveGroup({
      ...group,
      members: [
        ...group.members,
        { id: generateId("mem"), name: name.trim(), email: email.trim() || undefined, pixKey: pix.trim() || undefined },
      ],
    });
    setName("");
    setEmail("");
    setPix("");
  };

  return (
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <section className="card">
        <h2 className="card-title">Quem participa</h2>
        <ul className="mt-2 divide-y divide-line">
          {group.members.map((m) => (
            <li key={m.id} className="flex items-center gap-3 py-2.5">
              <Avatar name={m.shareName ?? m.name} isMe={m.isCurrentUser} />
              <div className="min-w-0">
                <p className="truncate font-medium">{m.name}</p>
                {(m.pixKey || m.email) && (
                  <p className="truncate text-sm text-muted">{m.pixKey ? `Pix ${m.pixKey}` : m.email}</p>
                )}
              </div>
            </li>
          ))}
        </ul>
        {(!group.ownerUid || group.ownerUid === user?.uid) && (
          <button
            onClick={() => {
              if (window.confirm(`Excluir o grupo ${group.name} inteiro, com todos os gastos?`)) removeGroup(group.id);
            }}
            className="mt-2 min-h-11 text-sm font-semibold text-outflow underline-offset-4 hover:underline"
          >
            Excluir grupo
          </button>
        )}
      </section>
      <form onSubmit={add} className="card space-y-4">
        <h2 className="card-title">Pôr mais alguém</h2>
        <div>
          <label htmlFor="member-name" className="label">
            Nome
          </label>
          <input id="member-name" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} className="field" />
        </div>
        <div>
          <label htmlFor="member-pix" className="label">
            Chave Pix <span className="font-normal text-muted">(opcional)</span>
          </label>
          <input id="member-pix" maxLength={120} value={pix} onChange={(e) => setPix(e.target.value)} className="field" />
        </div>
        <div>
          <label htmlFor="member-email" className="label">
            E-mail <span className="font-normal text-muted">(opcional)</span>
          </label>
          <input id="member-email" type="email" maxLength={200} value={email} onChange={(e) => setEmail(e.target.value)} className="field" />
        </div>
        <button type="submit" disabled={!name.trim()} className="btn-primary w-full">
          <UserPlus className="h-4 w-4" /> Adicionar
        </button>
      </form>
    </div>
  );
}
