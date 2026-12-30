"use client";

import React, { useState } from "react";
import { ChevronRight, Undo2 } from "lucide-react";
import { Dialog } from "@/components/ui/Dialog";
import { NoteTotal } from "@/components/ui/Note";
import { useFinance } from "@/context/FinanceContext";
import type { Bill } from "@/lib/finance/bills";
import { daysBetween } from "@/lib/finance/insights";
import { cn, formatBRL, formatDateBR } from "@/lib/utils";

function dueLabel({ dateISO, type, status }: Bill, todayISO: string): { text: string; className: string } {
  const date = formatDateBR(dateISO).slice(0, 5);
  const isIncome = type === "income";
  if (status === "paid") return { text: `${isIncome ? "Recebida, de" : "Paga, de"} ${date}`, className: "text-muted" };
  const days = daysBetween(todayISO, dateISO);
  if (days < 0) return { text: `Atrasada desde ${date}`, className: "font-semibold text-outflow" };
  if (isIncome) return { text: days === 0 ? "A receber hoje" : `A receber em ${date}`, className: "font-medium text-inflow" };
  if (days === 0) return { text: "Vence hoje", className: "font-semibold text-pending" };
  if (days === 1) return { text: "Vence amanhã", className: "font-semibold text-pending" };
  if (days <= 7) return { text: `Vence em ${days} dias`, className: "font-medium text-pending" };
  return { text: `Vence ${date}`, className: "text-muted" };
}

/** Cada conta com o botão que resolve. A fatura abre a lista de compras. */
export function BillList({ bills, todayISO }: { bills: Bill[]; todayISO: string }) {
  const { setTransactionsStatus, notify } = useFinance();
  const [invoiceId, setInvoiceId] = useState<string | null>(null);
  const invoice = bills.find((b) => b.id === invoiceId);

  const settle = (bill: Bill) => {
    const ids = bill.transactions.filter((t) => t.status === "pending").map((t) => t.id);
    setTransactionsStatus(ids, "paid");
    notify({
      tone: "success",
      text: `${bill.title}, ${formatBRL(bill.amountCents)}, ${bill.type === "income" ? "recebida" : "paga"}.`,
      action: { label: "Desfazer", run: () => setTransactionsStatus(ids, "pending") },
    });
  };

  return (
    <>
      <ul className="divide-y divide-dashed divide-ink/25">
        {bills.map((bill) => {
          const due = dueLabel(bill, todayISO);
          const isPaid = bill.status === "paid";
          const [{ installmentIndex, totalInstallments }] = bill.transactions;
          const text = (
            <>
              <span className={cn("block truncate font-medium", isPaid && "text-muted")}>
                {bill.title}
                {!bill.isInvoice && totalInstallments ? <span className="text-sm font-normal text-muted"> {installmentIndex} de {totalInstallments}</span> : null}
              </span>
              <span className={cn("block text-sm", due.className)}>{due.text}</span>
            </>
          );
          return (
            <li key={bill.id} className="flex items-center gap-3 py-2">
              {bill.isInvoice ? (
                <button
                  onClick={() => setInvoiceId(bill.id)}
                  aria-label={`Ver compras: ${bill.title}`}
                  className="-mx-2 flex min-h-11 min-w-0 flex-1 items-center gap-1 rounded-xl px-2 text-left transition-colors duration-100 hover:bg-surface"
                >
                  <span className="min-w-0">{text}</span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
                </button>
              ) : (
                <div className="min-w-0 flex-1">{text}</div>
              )}
              <span className={cn("shrink-0 font-semibold", isPaid && "text-muted")}>
                {bill.type === "income" && "+ "}
                {formatBRL(bill.amountCents)}
              </span>
              {isPaid ? (
                <button
                  onClick={() => setTransactionsStatus(bill.transactions.map((t) => t.id), "pending")}
                  aria-label={`Desmarcar ${bill.title}`}
                  className="btn-icon -mr-2"
                >
                  <Undo2 className="h-4 w-4" />
                </button>
              ) : (
                <button onClick={() => settle(bill)} aria-label={`${bill.type === "income" ? "Recebi" : "Paguei"} ${bill.title}`} className="btn shrink-0 bg-paper px-3 text-ink hover:bg-ink hover:text-white">
                  {bill.type === "income" ? "Recebi" : "Paguei"}
                </button>
              )}
            </li>
          );
        })}
      </ul>

      {invoice && (
        <Dialog title={invoice.title} onClose={() => setInvoiceId(null)}>
          <div className="receipt bg-paper px-5 pb-9 pt-4">
            <p className="text-sm font-semibold">Vence em {formatDateBR(invoice.dateISO)}</p>
            <ul className="mt-3 space-y-2 border-t-2 border-dashed border-ink/40 pt-3">
              {invoice.transactions.map((t) => (
                <li key={t.id} className="flex justify-between gap-4">
                  <span className="min-w-0">
                    <span className="block break-words">{t.title}</span>
                    <span className="block text-sm">
                      {formatDateBR(t.purchaseDateISO ?? t.dateISO).slice(0, 5)}
                      {t.totalInstallments ? `, parcela ${t.installmentIndex} de ${t.totalInstallments}` : ""}
                      {t.status === "paid" && invoice.status === "pending" ? ", já paga" : ""}
                    </span>
                  </span>
                  <span className="shrink-0 font-semibold">{formatBRL(t.amountCents)}</span>
                </li>
              ))}
            </ul>
            <dl>
              <NoteTotal label={invoice.status === "paid" ? "Total pago" : "Total a pagar"} value={formatBRL(invoice.amountCents)} />
            </dl>
          </div>
          {invoice.status === "pending" && (
            <button
              onClick={() => {
                settle(invoice);
                setInvoiceId(null);
              }}
              className="btn-primary mt-4 min-h-14 w-full text-base"
            >
              Paguei a fatura
            </button>
          )}
        </Dialog>
      )}
    </>
  );
}
