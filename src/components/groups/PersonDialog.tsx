"use client";

import React, { useState } from "react";
import { Send } from "lucide-react";
import { PersonFields } from "@/components/groups/PersonFields";
import { Dialog } from "@/components/ui/Dialog";
import { useFinance } from "@/context/FinanceContext";
import { formatContact, isPhone, normalizeContact } from "@/lib/contact";
import { EMPTY_PERSON, personExtra, personPix, personProblem, personToMember, type PersonDraft } from "@/lib/person";
import { generateId } from "@/lib/utils";
import type { GroupMember, SplitGroup } from "@/types/finance";

/** Põe alguém no grupo ou edita quem está nele: o dono, qualquer pessoa; os outros, só a si mesmos. */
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
  const { user, userName, myContacts, addGroupMembers, updateGroupMember, saveMyGroupProfile, setMemberAccess, notify } = useFinance();
  const isMe = Boolean(member?.isCurrentUser);
  const loginContact = isMe ? (member?.contact ?? myContacts[0]) : member?.hasAccess ? member.contact : undefined;
  // O que a própria pessoa informou, só ela muda.
  const lockedPix = !isMe && member?.hasAccess && !member.isPixNoted ? member.pixKey : undefined;
  const isNameLocked = !isMe && Boolean(member?.hasAccess && member.shareName);
  const [person, setPerson] = useState<PersonDraft>(() => {
    if (!member) return EMPTY_PERSON;
    const contact = loginContact ?? member.contact;
    const isPixContact = contact !== undefined && member.pixKey === contact;
    return {
      name: isMe ? (member.shareName ?? userName ?? "") : member.name,
      contactText: contact ? formatContact(contact) : "",
      isPixContact,
      pixText: isPixContact ? "" : (member.pixKey ?? ""),
      extraText: member.extraContact ? formatContact(member.extraContact) : "",
    };
  });
  const [error, setError] = useState<string | null>(null);
  const contact = normalizeContact(person.contactText);
  const calls = user !== null && !isMe && contact !== null && contact !== member?.contact;

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    const others = group.members.filter((m) => m !== member).map((m) => m.contact);
    const problem = personProblem(person, isMe ? [] : myContacts, others);
    if (problem) return setError(problem);
    const name = person.name.trim();
    const pixKey = personPix(person);
    const extraContact = personExtra(person) ?? undefined;
    if (!member) addGroupMembers(group.id, [personToMember(person, generateId("mem"))]);
    // Apagar o Pix também é resposta; nunca ter dito, não.
    else if (isMe) saveMyGroupProfile(group.id, { shareName: name, pixKey: pixKey ?? (member.pixKey && ""), extraContact: extraContact ?? "" });
    else {
      updateGroupMember(group.id, member.id, { name, pixKey: lockedPix ? undefined : pixKey, extraContact });
      if (!loginContact) setMemberAccess(group.id, member.id, contact);
    }
    if (member && !calls) notify({ tone: "success", text: `${isMe ? "Seu perfil no grupo" : name}: alteração salva.` });
    if (calls) onCall(contact);
    onClose();
  };

  const hint = isMe
    ? "Quem está no grupo vê estes dados."
    : loginContact
      ? "O que a pessoa informar no app dela vale mais do que o que você anotar."
      : user
        ? "Com WhatsApp ou e-mail, a pessoa recebe o convite pra ver o grupo no app dela."
        : "Pra pessoa ver o grupo no app dela, entre na sua conta.";

  return (
    <Dialog title={isMe ? "Seu perfil no grupo" : member ? `Editar ${member.name}` : "Pôr alguém"} onClose={onClose}>
      <form onSubmit={save} className="space-y-4">
        <PersonFields
          id="member"
          autoFocus
          person={person}
          loginContact={loginContact}
          hasContact={!isMe || loginContact !== undefined}
          hasExtra={member !== undefined}
          lockedPix={lockedPix}
          isNameLocked={isNameLocked}
          onChange={(change) => {
            setPerson((p) => ({ ...p, ...change }));
            setError(null);
          }}
        />
        {error ? (
          <p role="alert" className="text-sm font-medium text-outflow">
            {error}
          </p>
        ) : (
          <p className="text-sm text-muted">{hint}</p>
        )}
        <button type="submit" disabled={!person.name.trim()} className="btn-primary min-h-14 w-full text-base">
          {calls && <Send className="h-4 w-4" />}
          {calls ? (isPhone(contact) ? "Salvar e chamar no WhatsApp" : "Salvar e chamar por e-mail") : member ? "Salvar" : "Pôr no grupo"}
        </button>
      </form>
    </Dialog>
  );
}
