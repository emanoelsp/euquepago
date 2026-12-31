import { isPhone, normalizeContact } from "@/lib/contact";
import type { GroupMember } from "@/types/finance";

/** Uma pessoa sendo posta em um grupo, do jeito que está escrita na tela. */
export interface PersonDraft {
  name: string;
  contactText: string;
  /** O celular ou e-mail dela também é a chave Pix. */
  isPixContact: boolean;
  pixText: string;
  /** O segundo contato: WhatsApp de quem entra com e-mail, e-mail de quem entra com celular. */
  extraText: string;
}

export const EMPTY_PERSON: PersonDraft = { name: "", contactText: "", isPixContact: false, pixText: "", extraText: "" };

export const isBlankPerson = (p: PersonDraft) => !p.name.trim() && !p.contactText.trim() && !p.pixText.trim();

export function personPix(p: PersonDraft): string | undefined {
  const contact = normalizeContact(p.contactText);
  return (p.isPixContact && contact) || p.pixText.trim() || undefined;
}

/** Celular quando o primeiro contato é e-mail, e o contrário. `null` = escrito errado. */
export function personExtra(p: PersonDraft): string | undefined | null {
  const contact = normalizeContact(p.contactText);
  if (!contact || !p.extraText.trim()) return undefined;
  const extra = normalizeContact(p.extraText);
  return extra && isPhone(extra) !== isPhone(contact) ? extra : null;
}

export const personToMember = (p: PersonDraft, id: string): GroupMember => ({
  id,
  name: p.name.trim(),
  contact: normalizeContact(p.contactText) ?? undefined,
  pixKey: personPix(p),
});

/** O que impede de pôr a pessoa no grupo. Um contato é uma pessoa: repetido, uma delas veria as contas da outra. */
export function personProblem(p: PersonDraft, myContacts: string[], takenContacts: (string | undefined)[]): string | null {
  const contact = normalizeContact(p.contactText);
  if (!p.name.trim()) return "Ponha o nome.";
  if (p.contactText.trim() && !contact) return "Confira: WhatsApp com DDD ou e-mail completo.";
  if (personExtra(p) === null) return isPhone(contact ?? "") ? "Confira o e-mail." : "Confira o WhatsApp, com DDD.";
  if (contact && myContacts.includes(contact)) return "Este contato é seu. Você já está no grupo.";
  if (contact && takenContacts.includes(contact)) return `Este ${isPhone(contact) ? "WhatsApp" : "e-mail"} já está no grupo.`;
  return null;
}
