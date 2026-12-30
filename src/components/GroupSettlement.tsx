"use client";

import React, { useRef, useState } from "react";
import { Check, Copy, Send } from "lucide-react";
import { TransferList } from "@/components/groups/TransferList";
import { useFinance } from "@/context/FinanceContext";
import { buildChargeMessage, buildGroupSummary, type GroupSettlementSummary } from "@/lib/finance/splitwise";
import type { SettlementTransfer, SplitGroup } from "@/types/finance";

interface Props {
  group: SplitGroup;
  settlement: GroupSettlementSummary;
}

/** Sem número: o WhatsApp abre a lista de contatos com o texto pronto, então ninguém precisa ter o app. */
function openWhatsApp(text: string) {
  window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener");
}

/** Monte com `key={group.id}`: os campos começam com os dados do grupo aberto. */
export function GroupSettlement({ group, settlement }: Props) {
  const { user, saveMyGroupProfile, notify } = useFinance();
  const me = group.members.find((m) => m.isCurrentUser);
  const [myName, setMyName] = useState(me?.shareName ?? user?.displayName ?? "");
  const [myPix, setMyPix] = useState(me?.pixKey ?? "");
  const [missingName, setMissingName] = useState(false);
  const [copied, setCopied] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);

  /** Grava nome e Pix no grupo e devolve o grupo pronto para virar mensagem; `null` se falta o nome. */
  const prepareGroup = (): SplitGroup | null => {
    if (!me) return group;
    const shareName = myName.trim();
    const pixKey = myPix.trim() || undefined;
    if (!shareName) {
      setMissingName(true);
      nameRef.current?.focus();
      return null;
    }
    if (shareName === me.shareName && pixKey === me.pixKey) return group;
    saveMyGroupProfile(group.id, { shareName, pixKey });
    return {
      ...group,
      members: group.members.map((m) => (m.id === me.id ? { ...m, shareName, pixKey } : m)),
    };
  };

  const sendSummary = () => {
    const ready = prepareGroup();
    if (ready) openWhatsApp(buildGroupSummary(ready, settlement));
  };

  const sendCharge = (transfer: SettlementTransfer) => {
    const ready = prepareGroup();
    if (ready) openWhatsApp(buildChargeMessage(ready, transfer));
  };

  const copySummary = async () => {
    const ready = prepareGroup();
    if (!ready) return;
    try {
      await navigator.clipboard.writeText(buildGroupSummary(ready, settlement));
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      notify({ tone: "error", text: "O navegador não deixou copiar. Tente de novo." });
    }
  };

  return (
    <>
      <section className="space-y-2">
        <h3 className="font-semibold">Para acertar</h3>
        <TransferList group={group} onCharge={sendCharge} />
      </section>

      <section className="space-y-3 border-t border-line pt-4">
        <div>
          <h3 className="font-semibold">Mandar para a turma</h3>
          <p className="mt-0.5 text-sm text-muted">A mensagem vai pronta. Ninguém precisa ter o app.</p>
        </div>
        {me && (
          <>
            <div>
              <label htmlFor="share-name" className="label">
                Seu nome na mensagem
              </label>
              <input
                id="share-name"
                ref={nameRef}
                value={myName}
                autoComplete="name"
                aria-invalid={missingName}
                aria-describedby={missingName ? "share-name-error" : undefined}
                onChange={(e) => {
                  setMyName(e.target.value);
                  setMissingName(false);
                }}
                className="field"
              />
              {missingName && (
                <p id="share-name-error" role="alert" className="mt-1 text-sm text-outflow">
                  Escreva seu nome, para saberem a quem pagar.
                </p>
              )}
            </div>
            <div>
              <label htmlFor="share-pix" className="label">
                Seu Pix <span className="font-normal text-muted">(opcional)</span>
              </label>
              <input id="share-pix" value={myPix} onChange={(e) => setMyPix(e.target.value)} className="field" />
            </div>
          </>
        )}
        <div className="flex gap-2">
          <button onClick={sendSummary} className="btn-primary flex-1">
            <Send className="h-4 w-4" /> Enviar resumo
          </button>
          <button onClick={copySummary} className="btn-quiet shrink-0">
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            {copied ? "Copiado" : "Copiar"}
          </button>
        </div>
      </section>
    </>
  );
}
