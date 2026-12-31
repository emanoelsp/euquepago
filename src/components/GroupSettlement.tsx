"use client";

import React, { useState } from "react";
import { Check, Copy, Send } from "lucide-react";
import { TransferList } from "@/components/groups/TransferList";
import { useWhatsApp } from "@/components/groups/useWhatsApp";
import { useFinance } from "@/context/FinanceContext";
import { buildChargeMessage, buildGroupSummary, type GroupSettlementSummary } from "@/lib/finance/splitwise";
import type { SplitGroup } from "@/types/finance";

export function GroupSettlement({ group, settlement }: { group: SplitGroup; settlement: GroupSettlementSummary }) {
  const { notify } = useFinance();
  const { send, editProfile, dialog } = useWhatsApp();
  const [copied, setCopied] = useState(false);

  const copySummary = async () => {
    try {
      await navigator.clipboard.writeText(buildGroupSummary(group, settlement, window.location.origin));
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      notify({ tone: "error", text: "O navegador não deixou copiar. Tente de novo." });
    }
  };

  return (
    <>
      <TransferList group={group} onCharge={(transfer) => send(group, (ready) => buildChargeMessage(ready, transfer, window.location.origin), transfer.fromMemberId)} />
      <div className="mt-4 flex flex-wrap gap-2">
        <button onClick={() => send(group, (ready) => buildGroupSummary(ready, settlement, window.location.origin))} className="btn-primary flex-1 whitespace-nowrap px-3">
          <Send className="h-4 w-4" /> Mandar pra turma
        </button>
        <button onClick={copySummary} className="btn-quiet shrink-0">
          {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
          {copied ? "Copiado" : "Copiar"}
        </button>
      </div>
      {group.members.some((m) => m.isCurrentUser) && (
        <button onClick={() => editProfile(group)} className="mt-1 min-h-11 text-sm font-semibold text-brand underline-offset-4 hover:underline">
          Mudar meu nome e Pix
        </button>
      )}
      {dialog}
    </>
  );
}
