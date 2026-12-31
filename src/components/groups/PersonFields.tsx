"use client";

import { formatContact, isPhone, normalizeContact } from "@/lib/contact";
import type { PersonDraft } from "@/lib/person";

/** Nome, contato e Pix de uma pessoa. O mesmo para criar o grupo, pôr alguém e editar depois. */
export function PersonFields({
  id,
  person,
  onChange,
  autoFocus,
  loginContact,
  hasContact = true,
  hasExtra = false,
  lockedPix,
  isNameLocked = false,
}: {
  id: string;
  person: PersonDraft;
  onChange: (change: Partial<PersonDraft>) => void;
  autoFocus?: boolean;
  /** Contato com que a pessoa entra no app: aparece, mas não muda. */
  loginContact?: string;
  /** Sem conta, a própria pessoa não tem contato a informar. */
  hasContact?: boolean;
  /** Pede também o outro contato. */
  hasExtra?: boolean;
  /** Pix que a própria pessoa informou: ninguém muda por ela. */
  lockedPix?: string;
  isNameLocked?: boolean;
}) {
  const contact = normalizeContact(person.contactText);
  return (
    <div className="space-y-4">
      <div>
        <label htmlFor={`${id}-name`} className="label">
          Nome
        </label>
        <input
          id={`${id}-name`}
          data-autofocus={autoFocus || undefined}
          maxLength={120}
          autoComplete="off"
          placeholder="Victoria"
          value={person.name}
          readOnly={isNameLocked}
          onChange={(e) => onChange({ name: e.target.value })}
          className="field read-only:bg-surface read-only:text-muted"
        />
      </div>
      {loginContact ? (
        <p className="text-sm text-muted">
          Entra no app com <span className="break-all font-semibold text-ink">{formatContact(loginContact)}</span>. Este não muda.
        </p>
      ) : hasContact && (
        <div>
          <label htmlFor={`${id}-contact`} className="label">
            WhatsApp ou e-mail <span className="font-normal text-muted">(se quiser)</span>
          </label>
          <input
            id={`${id}-contact`}
            maxLength={200}
            autoComplete="off"
            autoCapitalize="none"
            placeholder="(11) 98888-7777"
            value={person.contactText}
            onChange={(e) => onChange({ contactText: e.target.value })}
            className="field"
          />
        </div>
      )}
      {hasExtra && contact && (
        <div>
          <label htmlFor={`${id}-extra`} className="label">
            {isPhone(contact) ? "E-mail" : "WhatsApp"} <span className="font-normal text-muted">(se quiser)</span>
          </label>
          <input
            id={`${id}-extra`}
            maxLength={200}
            autoComplete="off"
            autoCapitalize="none"
            inputMode={isPhone(contact) ? "email" : "tel"}
            placeholder={isPhone(contact) ? "nome@email.com" : "(11) 98888-7777"}
            value={person.extraText}
            onChange={(e) => onChange({ extraText: e.target.value })}
            className="field"
          />
        </div>
      )}
      {lockedPix && (
        <p className="text-sm text-muted">
          Pix <span className="break-all font-semibold text-ink">{formatContact(lockedPix)}</span>. Só {person.name} muda.
        </p>
      )}
      {!lockedPix && contact && (
        <label className="flex min-h-11 cursor-pointer items-center gap-3 font-medium">
          <input
            type="checkbox"
            checked={person.isPixContact}
            onChange={(e) => onChange({ isPixContact: e.target.checked })}
            className="h-5 w-5 shrink-0 accent-brand"
          />
          O Pix é este {isPhone(contact) ? "WhatsApp" : "e-mail"}
        </label>
      )}
      {!lockedPix && !(contact && person.isPixContact) && (
        <div>
          <label htmlFor={`${id}-pix`} className="label">
            {contact ? "Outra chave Pix" : "Chave Pix"} <span className="font-normal text-muted">(se quiser)</span>
          </label>
          <input
            id={`${id}-pix`}
            maxLength={120}
            autoComplete="off"
            autoCapitalize="none"
            value={person.pixText}
            onChange={(e) => onChange({ pixText: e.target.value })}
            className="field"
          />
        </div>
      )}
    </div>
  );
}
