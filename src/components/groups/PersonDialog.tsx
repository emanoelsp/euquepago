"use client";

import React, { useState } from "react";
import { Send } from "lucide-react";
import { Dialog } from "@/components/ui/Dialog";
import { useFinance } from "@/context/FinanceContext";
import { isPhone, normalizeContact } from "@/lib/contact";
import { generateId } from "@/lib/utils";
import type { GroupMember, SplitGroup } from "@/types/finance";

/** Põe alguém no grupo, ou chama quem já está nele só pelo nome. */
export function PersonDialog({
  group,
  member,
  onClose,
  onCall,
}: {
  group: SplitGroup;
  member?: GroupMember;
  onClose: () => void;
  /** Abre a mensagem do convite pronta para este contato. */
  onCall: (contact: string) => void;
}) {
  const { user, myContacts, addGroupMembers, setMemberAccess } = useFinance();
  const [name, setName] = useState(member?.name ?? "");
  const [contactText, setContactText] = useState("");
  const [pix, setPix] = useState("");
  const [error, setError] = useState<string | null>(null);
  const contact = normalizeContact(contactText);

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    if (contactText.trim() && !contact) return setError("Confira: celular com DDD ou e-mail completo.");
    // Um contato é uma pessoa: repetido, uma delas veria as contas da outra.
    if (contact && myContacts.includes(contact)) return setError("Este contato é seu. Você já está no grupo.");
    if (contact && group.members.some((m) => m.contact === contact)) return setError("Este contato já está no grupo.");

    if (member) setMemberAccess(group.id, member.id, contact);
    else addGroupMembers(group.id, [{ id: generateId("mem"), name: name.trim(), contact: contact ?? undefined, pixKey: pix.trim() || undefined }]);
    if (contact) onCall(contact);
    onClose();
  };

  return (
    <Dialog title={member ? `Chamar ${member.name}` : "Pôr alguém"} onClose={onClose}>
      <form onSubmit={save} className="space-y-4">
        {!member && (
          <div>
            <label htmlFor="member-name" className="label">
              Nome
            </label>
            <input id="member-name" data-autofocus required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} className="field" />
          </div>
        )}
        {user ? (
          <div>
            <label htmlFor="member-contact" className="label">
              Celular ou e-mail {!member && <span className="font-normal text-muted">(se quiser)</span>}
            </label>
            <input
              id="member-contact"
              data-autofocus={member ? true : undefined}
              required={member !== undefined}
              maxLength={200}
              autoCapitalize="none"
              placeholder="(11) 98888-7777"
              value={contactText}
              aria-describedby="member-contact-hint"
              aria-invalid={error !== null}
              onChange={(e) => {
                setContactText(e.target.value);
                setError(null);
              }}
              className="field"
            />
            <p id="member-contact-hint" role={error ? "alert" : undefined} className={`mt-1.5 text-sm ${error ? "text-outflow" : "text-muted"}`}>
              {error ?? "Quem já tem conta com ele recebe o convite dentro do app."}
            </p>
          </div>
        ) : (
          <p className="rounded-xl bg-brand-tint px-4 py-3 text-sm">Pra pessoa ver o grupo no app dela, entre na sua conta e crie o grupo por lá.</p>
        )}
        {!member && !contactText.trim() && (
          <div>
            <label htmlFor="member-pix" className="label">
              Chave Pix <span className="font-normal text-muted">(se quiser)</span>
            </label>
            <input id="member-pix" maxLength={120} value={pix} onChange={(e) => setPix(e.target.value)} className="field" />
          </div>
        )}
        <button type="submit" disabled={!name.trim()} className="btn-primary min-h-14 w-full text-base">
          {contact && <Send className="h-4 w-4" />}
          {contact ? (isPhone(contact) ? "Chamar no WhatsApp" : "Chamar por e-mail") : member ? "Chamar" : "Pôr no grupo"}
        </button>
      </form>
    </Dialog>
  );
}
