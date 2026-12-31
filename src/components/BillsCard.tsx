"use client";

import React, { useState } from "react";
import { BillList } from "@/components/BillList";
import { RemindButton } from "@/components/RemindButton";
import { Note } from "@/components/ui/Note";
import type { Bill } from "@/lib/finance/bills";
import { formatBRL } from "@/lib/utils";

/** O que falta do mês; o que já foi pago fica recolhido. */
export function BillsCard({ bills, todayISO }: { bills: Bill[]; todayISO: string }) {
  const [showPaid, setShowPaid] = useState(false);
  const pending = bills.filter((b) => b.status === "pending");
  const paid = bills.filter((b) => b.status === "paid");
  const sumOf = (type: Bill["type"]) => pending.filter((b) => b.type === type).reduce((sum, b) => sum + b.amountCents, 0);
  const toPayCents = sumOf("expense");
  const toReceiveCents = sumOf("income");

  return (
    <Note aria-labelledby="bills-title">
      <h2 id="bills-title" className="card-title">
        Contas do mês
      </h2>
      <p className="mb-2 mt-1 text-sm text-muted">
        {bills.length === 0
          ? "Nenhuma conta neste mês. Lance um fixo, como aluguel ou salário, e ele aparece aqui todo mês."
          : pending.length === 0
            ? "Tudo pago."
            : [toPayCents > 0 && `Falta pagar ${formatBRL(toPayCents)}.`, toReceiveCents > 0 && `Falta receber ${formatBRL(toReceiveCents)}.`]
                .filter(Boolean)
                .join(" ")}
      </p>
      <BillList bills={pending} todayISO={todayISO} />
      <RemindButton bills={pending} todayISO={todayISO} className="mt-3 self-start" />
      {paid.length > 0 && (
        <>
          <button
            onClick={() => setShowPaid((v) => !v)}
            aria-expanded={showPaid}
            className="min-h-11 self-start text-sm font-semibold text-brand underline-offset-4 hover:underline"
          >
            {showPaid ? "Esconder as pagas" : paid.length === 1 ? "Ver a que já foi paga" : `Ver as ${paid.length} já pagas`}
          </button>
          {showPaid && <BillList bills={paid} todayISO={todayISO} />}
        </>
      )}
    </Note>
  );
}
