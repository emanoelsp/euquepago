"use client";

import React, { useState } from "react";
import { UserPlus } from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { useFinance } from "@/context/FinanceContext";
import { normalizeEmail } from "@/lib/storage/groupStore";
import { generateId } from "@/lib/utils";
import type { GroupMember, SplitGroup } from "@/types/finance";

export function GroupPeople({ group }: { group: SplitGroup }) {
  const { user, addGroupMembers, setMemberAccess, removeGroup, leaveGroup } = useFinance();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [pix, setPix] = useState("");
  const [emailError, setEmailError] = useState<string | null>(null);
  const isOwner = !group.ownerUid || group.ownerUid === user?.uid;

  /** Um e-mail é uma pessoa: repetido, uma delas veria as contas da outra. */
  const problemWith = (value: string, memberId?: string) => {
    const key = normalizeEmail(value);
    if (!key) return null;
    if (user?.email && key === normalizeEmail(user.email)) return "Este é o seu e-mail. Você já está no grupo.";
    if (group.members.some((m) => m.id !== memberId && m.email === key)) return "Este e-mail já está no grupo.";
    return null;
  };

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const problem = problemWith(email);
    setEmailError(problem);
    if (problem) return;
    addGroupMembers(group.id, [
      {
        id: generateId("mem"),
        name: name.trim(),
        email: email.trim() ? normalizeEmail(email) : undefined,
        pixKey: pix.trim() || undefined,
      },
    ]);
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
            <li key={m.id} className="py-2.5">
              <div className="flex items-center gap-3">
                <Avatar name={m.shareName ?? m.name} isMe={m.isCurrentUser} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{m.name}</p>
                  {m.pixKey && <p className="truncate text-sm text-muted">Pix {m.pixKey}</p>}
                  {user && !m.isCurrentUser && (
                    <p className="truncate text-sm text-muted">
                      {m.id === group.ownerMemberId ? "Criou o grupo" : m.email ? `Vê o grupo com ${m.email}` : "Não vê o grupo no app"}
                    </p>
                  )}
                </div>
                {isOwner && user && m.email && (
                  <button
                    onClick={() => {
                      if (window.confirm(`Tirar o acesso de ${m.name}? Os gastos lançados continuam no grupo.`)) {
                        setMemberAccess(group.id, m.id, null);
                      }
                    }}
                    aria-label={`Tirar o acesso de ${m.name}`}
                    className="min-h-11 shrink-0 text-sm font-semibold text-outflow underline-offset-4 hover:underline"
                  >
                    Tirar acesso
                  </button>
                )}
              </div>
              {isOwner && user && !m.isCurrentUser && !m.email && (
                <GiveAccess member={m} problemWith={problemWith} onSave={(value) => setMemberAccess(group.id, m.id, value)} />
              )}
            </li>
          ))}
        </ul>
        {isOwner ? (
          <button
            onClick={() => {
              if (window.confirm(`Excluir o grupo ${group.name} inteiro, com todos os gastos, para todo mundo?`)) removeGroup(group.id);
            }}
            className="mt-2 min-h-11 text-sm font-semibold text-outflow underline-offset-4 hover:underline"
          >
            Excluir grupo
          </button>
        ) : (
          <button
            onClick={() => {
              if (window.confirm(`Sair do grupo ${group.name}? Só quem criou pode pôr você de volta.`)) leaveGroup(group.id);
            }}
            className="mt-2 min-h-11 text-sm font-semibold text-outflow underline-offset-4 hover:underline"
          >
            Sair do grupo
          </button>
        )}
      </section>

      {isOwner && (
        <form onSubmit={add} className="card space-y-4">
          <h2 className="card-title">Pôr mais alguém</h2>
          <div>
            <label htmlFor="member-name" className="label">
              Nome
            </label>
            <input id="member-name" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} className="field" />
          </div>
          {user ? (
            <div>
              <label htmlFor="member-email" className="label">
                E-mail da conta <span className="font-normal text-muted">(opcional)</span>
              </label>
              <input
                id="member-email"
                type="email"
                maxLength={200}
                value={email}
                aria-describedby="member-email-hint"
                aria-invalid={emailError !== null}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setEmailError(null);
                }}
                className="field"
              />
              <p id="member-email-hint" role={emailError ? "alert" : undefined} className={`mt-1.5 text-sm ${emailError ? "text-outflow" : "text-muted"}`}>
                {emailError ?? "Quando a pessoa entrar no app com este e-mail, o grupo já aparece para ela."}
              </p>
            </div>
          ) : (
            <p className="rounded-xl bg-brand-tint px-4 py-3 text-sm">
              Para a pessoa ver o grupo no app dela, entre na sua conta e crie o grupo por lá.
            </p>
          )}
          <div>
            <label htmlFor="member-pix" className="label">
              Chave Pix <span className="font-normal text-muted">(opcional)</span>
            </label>
            <input id="member-pix" maxLength={120} value={pix} onChange={(e) => setPix(e.target.value)} className="field" />
          </div>
          <button type="submit" disabled={!name.trim()} className="btn-primary w-full">
            <UserPlus className="h-4 w-4" /> Adicionar
          </button>
        </form>
      )}
    </div>
  );
}

function GiveAccess({
  member,
  problemWith,
  onSave,
}: {
  member: GroupMember;
  problemWith: (email: string, memberId: string) => string | null;
  onSave: (email: string) => void;
}) {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const problem = problemWith(email, member.id);
        setError(problem);
        if (!problem && email.trim()) onSave(email);
      }}
      className="mt-2 pl-[3.25rem]"
    >
      <div className="flex gap-2">
        <input
          type="email"
          required
          maxLength={200}
          aria-label={`E-mail de ${member.name}`}
          placeholder="E-mail da conta"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="field min-w-0 flex-1"
        />
        <button type="submit" className="btn-quiet shrink-0">
          Dar acesso
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-1.5 text-sm text-outflow">
          {error}
        </p>
      )}
    </form>
  );
}
