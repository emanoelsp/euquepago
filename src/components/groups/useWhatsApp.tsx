"use client";

import React, { useRef, useState } from "react";
import { Dialog } from "@/components/ui/Dialog";
import { useFinance } from "@/context/FinanceContext";
import type { SplitGroup } from "@/types/finance";

type BuildMessage = (group: SplitGroup) => string;

/** Sem número: o WhatsApp abre a lista de contatos com o texto pronto, então ninguém precisa ter o app. */
const openWhatsApp = (text: string) => window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener");

/** Manda a mensagem na hora. Só pergunta nome e Pix quando faltam, e aproveita os que a pessoa pôs em outro grupo. */
export function useWhatsApp() {
  const { user, groups, saveMyGroupProfile } = useFinance();
  const [asking, setAsking] = useState<{ group: SplitGroup; build?: BuildMessage } | null>(null);
  const asked = useRef(new Set<string>());

  const profileFor = (group: SplitGroup) => {
    const mine = [group, ...groups].map((g) => g.members.find((m) => m.isCurrentUser));
    return {
      shareName: mine.find((m) => m?.shareName)?.shareName ?? user?.displayName ?? "",
      pixKey: mine.find((m) => m?.pixKey)?.pixKey ?? "",
    };
  };

  /** Grava o que mudou e devolve o grupo pronto para virar mensagem, sem esperar a tela atualizar. */
  const withProfile = (group: SplitGroup, shareName: string, pix: string): SplitGroup => {
    const me = group.members.find((m) => m.isCurrentUser);
    const pixKey = pix || undefined;
    if (!me || (me.shareName === shareName && me.pixKey === pixKey)) return group;
    saveMyGroupProfile(group.id, { shareName, pixKey });
    return { ...group, members: group.members.map((m) => (m === me ? { ...m, shareName, pixKey } : m)) };
  };

  const send = (group: SplitGroup, build: BuildMessage) => {
    const { shareName, pixKey } = profileFor(group);
    const isMember = group.members.some((m) => m.isCurrentUser);
    if (isMember && (!shareName || (!pixKey && !asked.current.has(group.id)))) {
      setAsking({ group, build });
      return;
    }
    openWhatsApp(build(isMember ? withProfile(group, shareName, pixKey) : group));
  };

  const dialog = asking && (
    <ShareProfileDialog
      {...profileFor(asking.group)}
      action={asking.build ? "Continuar no WhatsApp" : "Salvar"}
      onClose={() => setAsking(null)}
      onSave={(shareName, pixKey) => {
        asked.current.add(asking.group.id);
        const ready = withProfile(asking.group, shareName, pixKey);
        if (asking.build) openWhatsApp(asking.build(ready));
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
          <p className="mt-1.5 text-sm text-muted">Com ela, a cobrança vai com o Pix copia e cola já no valor certo.</p>
        </div>
        <button type="submit" disabled={!name.trim()} className="btn-primary min-h-14 w-full text-base">
          {action}
        </button>
      </form>
    </Dialog>
  );
}
