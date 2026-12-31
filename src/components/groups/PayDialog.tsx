"use client";

import React, { useState } from "react";
import { Check, Copy } from "lucide-react";
import { PaymentProof } from "@/components/groups/PaymentProof";
import { Dialog } from "@/components/ui/Dialog";
import { useFinance } from "@/context/FinanceContext";
import { buildPixCode } from "@/lib/finance/pix";
import { canConfirm, type TransferStatus } from "@/lib/finance/settlement";
import { formatBRL, generateId, getTodayISO } from "@/lib/utils";
import type { SplitGroup } from "@/types/finance";

/** Pagar em um toque: copia o Pix já com o valor. O app não move dinheiro. */
export function PayDialog({ group, item, onClose }: { group: SplitGroup; item: TransferStatus; onClose: () => void }) {
  const { user, saveGroupPayment, notify } = useFinance();
  const [copied, setCopied] = useState(false);
  const { id, transfer, payment } = item;
  const receiver = group.members.find((m) => m.id === transfer.toMemberId);
  const name = receiver?.shareName ?? receiver?.name ?? "quem recebe";
  const pixKey = receiver?.pixKey;
  const code = pixKey ? buildPixCode({ pixKey, receiverName: name, amountCents: transfer.amountCents }) : null;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code ?? pixKey ?? "");
      setCopied(true);
      setTimeout(() => setCopied(false), 4000);
    } catch {
      notify({ tone: "error", text: "O navegador não deixou copiar. Selecione a chave e copie." });
    }
  };

  const markPaid = () => {
    saveGroupPayment(group.id, { ...transfer, id: id ?? generateId("pay"), dateISO: payment?.dateISO ?? getTodayISO() });
    notify({ tone: "success", text: `${formatBRL(transfer.amountCents)} pra ${name}, pago.` });
    onClose();
  };

  return (
    <Dialog title={`Pagar ${name}`} onClose={onClose}>
      <div className="receipt bg-paper px-5 pb-9 pt-4">
        <p className="text-sm font-semibold">{group.name}</p>
        <p className="display mt-1 text-6xl">{formatBRL(transfer.amountCents)}</p>
        <p className="mt-3 break-all border-t-2 border-dashed border-ink/40 pt-3">
          {pixKey ? <>Pix: <span className="select-all font-semibold">{pixKey}</span></> : `${name} ainda não informou o Pix. Peça a chave e pague pelo seu banco.`}
        </p>
      </div>
      {pixKey && (
        <>
          <button onClick={copy} className="btn-primary mt-4 min-h-14 w-full text-base">
            {copied ? <Check className="h-5 w-5" /> : <Copy className="h-5 w-5" />}
            {copied ? "Copiado" : code ? "Copiar Pix com o valor" : "Copiar chave Pix"}
          </button>
          <p aria-live="polite" className="mt-2 text-pretty text-sm text-muted">
            {code ? "No app do seu banco, escolha Pix copia e cola." : "No app do seu banco, cole a chave e digite o valor."} Antes de confirmar, veja se
            o nome é o de {name}.{receiver?.isPixNoted && pixKey !== receiver.contact && ` Esta chave foi anotada por quem criou o grupo, e ${name} ainda não confirmou.`}
          </p>
        </>
      )}
      <div className="mt-5 border-t border-line pt-4">
        {id && user ? (
          <PaymentProof group={group} item={{ ...item, id }} />
        ) : canConfirm(group, transfer) ? (
          <button onClick={markPaid} className="btn-quiet w-full">
            Já paguei
          </button>
        ) : (
          <p className="text-sm text-muted">Quem confirma o pagamento é {name}, quando o dinheiro cair.</p>
        )}
      </div>
    </Dialog>
  );
}
