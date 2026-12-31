"use client";

import React, { useState } from "react";
import { Copy, Send, UserPlus } from "lucide-react";
import { PersonDialog } from "@/components/groups/PersonDialog";
import { Avatar } from "@/components/ui/Avatar";
import { accountName } from "@/context/useGroupActions";
import { useFinance } from "@/context/FinanceContext";
import { formatContact, isPhone } from "@/lib/contact";
import { buildInviteMessage } from "@/lib/finance/splitwise";
import { openWhatsApp } from "@/lib/whatsapp";
import type { GroupMember, SplitGroup } from "@/types/finance";

const LINK = "min-h-11 text-sm font-semibold underline-offset-4 hover:underline";

function describe(member: GroupMember, group: SplitGroup): string {
  if (member.id === group.ownerMemberId) return "Criou o grupo";
  if (member.isPending) return `Convite em ${formatContact(member.contact ?? "")}`;
  return member.contact ? `Entrou com ${formatContact(member.contact)}` : "Ainda não está no app";
}

export function GroupPeople({ group }: { group: SplitGroup }) {
  const { user, setMemberAccess, createInviteLink, removeGroup, leaveGroup, notify } = useFinance();
  // `null`: fechada; sem pessoa: pondo alguém novo.
  const [dialog, setDialog] = useState<{ member?: GroupMember } | null>(null);
  const isOwner = !group.ownerUid || group.ownerUid === user?.uid;
  const canInvite = isOwner && user !== null;
  const ownerName = isOwner ? "você" : (group.members.find((m) => m.id === group.ownerMemberId)?.name ?? "quem criou o grupo");

  const call = (contact = "") => {
    const link = createInviteLink(group.id);
    if (!link) return;
    const me = group.members.find((m) => m.isCurrentUser);
    const text = buildInviteMessage(group.name, me?.shareName || accountName(user), link);
    if (contact && !isPhone(contact)) {
      window.location.href = `mailto:${encodeURIComponent(contact)}?subject=${encodeURIComponent(`Racha ${group.name}`)}&body=${encodeURIComponent(text)}`;
    } else openWhatsApp(text, contact);
  };

  const copyLink = async () => {
    const link = createInviteLink(group.id);
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      notify({ tone: "success", text: "Link copiado. Vale por 7 dias." });
    } catch {
      notify({ tone: "error", text: "O navegador não deixou copiar. Mande pelo WhatsApp." });
    }
  };

  return (
    <div className="space-y-4">
      {canInvite && (
        <div className="flex gap-2">
          <button onClick={() => call()} className="btn-primary min-h-14 flex-1 text-base">
            <Send className="h-4 w-4" /> Chamar a turma
          </button>
          <button onClick={copyLink} className="btn-quiet min-h-14 shrink-0">
            <Copy className="h-4 w-4" /> Copiar link
          </button>
        </div>
      )}
      <section className="card">
        <div className="flex items-center justify-between gap-3">
          <h2 className="card-title">Quem participa</h2>
          {isOwner && (
            <button onClick={() => setDialog({})} className="btn-quiet shrink-0 whitespace-nowrap">
              <UserPlus className="h-4 w-4" /> Pôr alguém
            </button>
          )}
        </div>
        <ul className="mt-2 divide-y divide-line">
          {group.members.map((m) => (
            <li key={m.id} className="flex items-center gap-3 py-2.5">
              <Avatar name={m.shareName ?? m.name} isMe={m.isCurrentUser} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{m.name}</p>
                {user && !m.isCurrentUser && <p className="truncate text-sm text-muted">{describe(m, group)}</p>}
                {m.pixKey && <p className="truncate text-sm text-muted">Pix {formatContact(m.pixKey)}</p>}
                {m.isPixNoted && m.pixKey !== m.contact && <p className="text-sm text-pending">Anotado por {ownerName}, falta {m.name} confirmar</p>}
                {m.notedPix && (
                  <p className="break-words text-sm text-pending">
                    {ownerName} anotou o Pix {formatContact(m.notedPix)} pra você. Toque em Editar e diga o seu.
                  </p>
                )}
                {m.extraContact && <p className="truncate text-sm text-muted">{formatContact(m.extraContact)}</p>}
                {(isOwner || m.isCurrentUser) && (
                  <button onClick={() => setDialog({ member: m })} aria-label={`Editar ${m.name}`} className={`${LINK} mr-4 text-brand`}>
                    Editar
                  </button>
                )}
                {canInvite && m.contact && (
                  <button
                    onClick={() => {
                      if (m.isPending || window.confirm(`Tirar o acesso de ${m.name}? Os gastos lançados continuam no grupo.`)) {
                        setMemberAccess(group.id, m.id, null);
                      }
                    }}
                    aria-label={`${m.isPending ? "Cancelar o convite" : "Tirar o acesso"} de ${m.name}`}
                    className={`${LINK} text-outflow`}
                  >
                    {m.isPending ? "Cancelar convite" : "Tirar acesso"}
                  </button>
                )}
              </div>
              {canInvite && !m.isCurrentUser && (!m.contact || m.isPending) && (
                <button
                  onClick={() => (m.isPending ? call(m.contact) : setDialog({ member: m }))}
                  aria-label={`Chamar ${m.name}`}
                  className="btn shrink-0 bg-paper px-3 text-ink hover:bg-ink hover:text-white"
                >
                  Chamar
                </button>
              )}
            </li>
          ))}
        </ul>
      </section>
      {!user && <p className="text-sm text-muted">Pra cada um ver o grupo no próprio celular, entre na sua conta.</p>}
      <button
        onClick={() => {
          if (isOwner) {
            if (window.confirm(`Excluir o grupo ${group.name} inteiro, com todos os gastos, pra todo mundo?`)) removeGroup(group.id);
          } else if (window.confirm(`Sair do grupo ${group.name}? Pra voltar, você vai precisar de outro convite.`)) leaveGroup(group.id);
        }}
        className={`${LINK} text-outflow`}
      >
        {isOwner ? "Excluir grupo" : "Sair do grupo"}
      </button>
      {dialog && <PersonDialog group={group} member={dialog.member} onClose={() => setDialog(null)} onCall={call} />}
    </div>
  );
}
