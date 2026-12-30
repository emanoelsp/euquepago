"use client";

import React from "react";
import { ArrowRight, Check, Clock, Send } from "lucide-react";
import { PaymentProof } from "@/components/groups/PaymentProof";
import { useFinance } from "@/context/FinanceContext";
import { canConfirm, groupTransfers, type TransferStatus } from "@/lib/finance/settlement";
import { paymentState } from "@/lib/finance/paymentState";
import { formatBRL, generateId, getTodayISO } from "@/lib/utils";
import type { SettlementTransfer, SplitGroup } from "@/types/finance";

const LINK = "min-h-11 font-semibold underline-offset-4 hover:underline";

const CHIP = {
  unpaid: { label: "Falta pagar", className: "bg-line text-ink" },
  review: { label: "Pendente", className: "bg-pending-tint text-pending" },
  checked: { label: "Conferido, falta confirmar", className: "bg-brand-tint text-brand" },
  paid: { label: "Pago", className: "bg-inflow-tint text-inflow" },
};

/** Quem paga quem. Com o racha fechado, cada linha diz se já foi pago, e quem deve envia o comprovante. */
export function TransferList({ group, onCharge }: { group: SplitGroup; onCharge: (transfer: SettlementTransfer) => void }) {
  const { user, saveGroupPayment, notify } = useFinance();
  const me = group.members.find((m) => m.isCurrentUser);
  const names = new Map(group.members.map((m) => [m.id, m.name]));
  const isMine = ({ transfer }: TransferStatus) => transfer.fromMemberId === me?.id || transfer.toMemberId === me?.id;
  const items = groupTransfers(group).sort((a, b) => Number(isMine(b)) - Number(isMine(a)));

  if (items.length === 0) {
    return <p className="rounded-xl bg-inflow-tint p-3 text-sm text-inflow">Tudo acertado. Ninguém deve nada.</p>;
  }

  const confirm = ({ id, transfer, payment }: TransferStatus) => {
    saveGroupPayment(group.id, {
      ...transfer,
      id: id ?? generateId("pay"),
      dateISO: payment?.dateISO ?? getTodayISO(),
      transactionId: payment?.transactionId,
    });
    notify({
      tone: "success",
      text: `Pagamento de ${names.get(transfer.fromMemberId)} para ${names.get(transfer.toMemberId)} registrado.`,
    });
  };

  return (
    <ul className="space-y-2">
      {items.map((item) => {
        const { id, transfer: t, payment } = item;
        const from = names.get(t.fromMemberId);
        const to = names.get(t.toMemberId);
        const state = paymentState(payment);
        const isPaid = state === "paid";
        const isChecked = state === "checked";
        const iReceive = t.toMemberId === me?.id;
        const iPay = t.fromMemberId === me?.id;
        const receiverPix = group.members.find((m) => m.id === t.toMemberId)?.pixKey;
        return (
          <li key={id ?? `${t.fromMemberId}-${t.toMemberId}`} className="rounded-xl bg-surface p-3 text-sm">
            <div className="flex items-center justify-between gap-2 font-bold">
              <span className="flex min-w-0 items-center gap-1.5">
                <span className="truncate">{from}</span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0 text-muted" aria-label="paga para" />
                <span className="truncate">{to}</span>
              </span>
              <span className="shrink-0">{formatBRL(t.amountCents)}</span>
            </div>

            {iPay && !isPaid && !isChecked && (
              <p className="mt-1 break-all text-muted">
                {receiverPix ? <>Pix de {to}: <span className="select-all font-semibold text-ink">{receiverPix}</span></> : `${to} ainda não informou o Pix.`}
              </p>
            )}
            {group.plan && (
              <p className={`chip mt-2 ${CHIP[state].className}`}>
                {isPaid ? <Check className="h-3.5 w-3.5" /> : <Clock className="h-3.5 w-3.5" />}
                {CHIP[state].label}
              </p>
            )}
            {isChecked && (
              <p className="mt-2 text-muted">
                {iReceive
                  ? `O comprovante de ${from} bate com o valor. Veja se o dinheiro caiu na sua conta antes de confirmar.`
                  : `O comprovante bate com o valor. Só ${to} pode confirmar que recebeu.`}
              </p>
            )}
            {state === "review" && payment?.reasons && (
              <ul className="mt-2 space-y-0.5 text-muted">
                {payment.reasons.map((reason) => (
                  <li key={reason}>{reason}</li>
                ))}
              </ul>
            )}

            <div className="mt-1 flex flex-wrap items-center gap-x-4">
              {iPay && id && user && !isPaid && !isChecked && (
                <div className="my-1.5 w-full">
                  <PaymentProof group={group} item={{ ...item, id }} />
                </div>
              )}
              {!iPay && !isPaid && !isChecked && (
                <button
                  onClick={() => onCharge(t)}
                  aria-label={`Cobrar ${from} no WhatsApp`}
                  className={`${LINK} flex items-center gap-1.5 text-brand`}
                >
                  <Send className="h-3.5 w-3.5" /> Cobrar no WhatsApp
                </button>
              )}
              {!isPaid && canConfirm(group, t) && (
                <button onClick={() => confirm(item)} className={`${LINK} text-muted hover:text-ink`}>
                  {iReceive ? "Já recebi" : "Marcar como pago"}
                </button>
              )}
              {payment && iReceive && !payment.contested && (
                <button
                  onClick={() =>
                    saveGroupPayment(group.id, {
                      ...payment,
                      status: "pending",
                      contested: true,
                      reasons: ["Quem recebe disse que não recebeu."],
                    })
                  }
                  className={`${LINK} text-outflow`}
                >
                  Não recebi
                </button>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
