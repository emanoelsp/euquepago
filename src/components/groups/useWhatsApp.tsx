"use client";

import React, { useState } from "react";
import { Dialog } from "@/components/ui/Dialog";
import { useFinance } from "@/context/FinanceContext";
import { isPhone } from "@/lib/contact";
import { shareProfile } from "@/lib/finance/splitwise";
import { openWhatsApp } from "@/lib/whatsapp";
import type { SplitGroup } from "@/types/finance";

const phoneOf = (group: SplitGroup, memberId?: string) => {
  const member = group.members.find((m) => m.id === memberId);
  // O contato confirmado vem antes da anotação.
  return [member?.contact, member?.extraContact].find((contact) => contact && isPhone(contact));
};

type BuildMessage = (group: SplitGroup) => string;

/** Manda a mensagem na hora. Na primeira vez em cada grupo, a pessoa confirma nome e Pix antes de qualquer envio. */
export function useWhatsApp() {
  const { user, groups, saveMyGroupProfile } = useFinance();
  const [asking, setAsking] = useState<{ group: SplitGroup; build?: BuildMessage; toMemberId?: string } | null>(null);
  const profileFor = (group: SplitGroup) => shareProfile(group, groups, user?.displayName ?? undefined);

  /** Grava e devolve o grupo pronto para virar mensagem, sem esperar a tela atualizar. */
  const withProfile = (group: SplitGroup, shareName: string, pixKey: string): SplitGroup => {
    saveMyGroupProfile(group.id, { shareName, pixKey });
    return { ...group, members: group.members.map((m) => (m.isCurrentUser ? { ...m, shareName, pixKey } : m)) };
  };

  /** Com `toMemberId` e o celular dela, abre direto a conversa da pessoa. */
  const send = (group: SplitGroup, build: BuildMessage, toMemberId?: string) => {
    if (profileFor(group).isConfirmed) openWhatsApp(build(group), phoneOf(group, toMemberId));
    else setAsking({ group, build, toMemberId });
  };

  const dialog = asking && (
    <ShareProfileDialog
      shareName={profileFor(asking.group).shareName}
      pixKey={profileFor(asking.group).pixKey}
      action={asking.build ? "Continuar no WhatsApp" : "Salvar"}
      onClose={() => setAsking(null)}
      onSave={(shareName, pixKey) => {
        const ready = withProfile(asking.group, shareName, pixKey);
        if (asking.build) openWhatsApp(asking.build(ready), phoneOf(ready, asking.toMemberId));
        setAsking(null);
      }}
    />
  );

  return { send, editProfile: (group: SplitGroup) => setAsking({ group }), dialog };
}

function ShareProfileDialog({
  shareName,
  pixKey,
  action,
  onSave,
  onClose,
}: {
  shareName: string;
  pixKey: string;
  action: string;
  onSave: (shareName: string, pixKey: string) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(shareName);
  const [pix, setPix] = useState(pixKey);
  return (
    <Dialog title="Pra quem é o Pix?" onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) onSave(name.trim(), pix.trim());
        }}
        className="space-y-4"
      >
        <div>
          <label htmlFor="share-name" className="label">
            Seu nome na mensagem
          </label>
          <input id="share-name" data-autofocus required maxLength={120} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} className="field" />
        </div>
        <div>
          <label htmlFor="share-pix" className="label">
            Sua chave Pix <span className="font-normal text-muted">(se quiser)</span>
          </label>
          <input id="share-pix" maxLength={120} value={pix} onChange={(e) => setPix(e.target.value)} className="field" />
          <p className="mt-1.5 text-sm text-muted">Com ela, a cobrança vai com um link que copia o Pix já no valor certo.</p>
        </div>
        <button type="submit" disabled={!name.trim()} className="btn-primary min-h-14 w-full text-base">
          {action}
        </button>
      </form>
    </Dialog>
  );
}
