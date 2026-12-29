"use client";

import React, { useRef, useState } from "react";
import { ArrowRight, Check, Copy, Send } from "lucide-react";
import { useFinance } from "@/context/FinanceContext";
import { buildChargeMessage, buildGroupSummary, type GroupSettlementSummary } from "@/lib/finance/splitwise";
import { formatBRL } from "@/lib/utils";
import type { SettlementTransfer, SplitGroup } from "@/types/finance";

interface Props {
  group: SplitGroup;
  settlement: GroupSettlementSummary;
  onSettle: (transfer: SettlementTransfer) => void;
}

/** Sem número: o WhatsApp abre a lista de contatos com o texto pronto, então ninguém precisa ter o app. */
function openWhatsApp(text: string) {
  window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener");
}

/** Monte com `key={group.id}`: os campos começam com os dados do grupo aberto. */
export function GroupSettlement({ group, settlement, onSettle }: Props) {
  const { user, saveGroup, notify } = useFinance();
  const me = group.members.find((m) => m.isCurrentUser);
  const names = new Map(group.members.map((m) => [m.id, m.name]));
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
    const updated = {
      ...group,
      members: group.members.map((m) => (m.id === me.id ? { ...m, shareName, pixKey } : m)),
    };
    saveGroup(updated);
    return updated;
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
        {settlement.transfers.length === 0 ? (
          <p className="rounded-xl bg-inflow-tint p-3 text-sm text-inflow">Tudo acertado. Ninguém deve nada.</p>
        ) : (
          <ul className="space-y-2">
            {settlement.transfers.map((t) => (
              <li key={`${t.fromMemberId}-${t.toMemberId}`} className="rounded-xl bg-surface px-3 pb-1 pt-3 text-sm">
                <div className="flex items-center justify-between gap-2 font-bold">
                  <span className="flex min-w-0 items-center gap-1.5">
                    <span className="truncate text-outflow">{names.get(t.fromMemberId)}</span>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0 text-muted" aria-label="paga para" />
                    <span className="truncate text-inflow">{names.get(t.toMemberId)}</span>
                  </span>
                  <span className="shrink-0">{formatBRL(t.amountCents)}</span>
                </div>
                <div className="flex flex-wrap gap-x-4">
                  {t.fromMemberId !== me?.id && (
                    <button
                      onClick={() => sendCharge(t)}
                      aria-label={`Cobrar ${names.get(t.fromMemberId)} no WhatsApp`}
                      className="flex min-h-11 items-center gap-1.5 font-semibold text-brand underline-offset-4 hover:underline"
                    >
                      <Send className="h-3.5 w-3.5" /> Cobrar no WhatsApp
                    </button>
                  )}
                  <button
                    onClick={() => onSettle(t)}
                    className="min-h-11 font-semibold text-muted underline-offset-4 hover:text-ink hover:underline"
                  >
                    Marcar como pago
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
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
