"use client";

import React, { useState } from "react";
import { Check } from "lucide-react";
import { useFinance } from "@/context/FinanceContext";
import { daysBetween } from "@/lib/finance/insights";
import { cn, formatBRL, formatDateBR } from "@/lib/utils";
import type { Transaction } from "@/types/finance";

const VISIBLE = 6;

function dueLabel(tx: Transaction, todayISO: string): { text: string; className: string } {
  const date = formatDateBR(tx.dateISO).slice(0, 5);
  const isIncome = tx.type === "income";
  if (tx.status === "paid") return { text: `${isIncome ? "Recebida" : "Paga"} em ${date}`, className: "text-muted" };
  const days = daysBetween(todayISO, tx.dateISO);
  if (days < 0) return { text: `Atrasada desde ${date}`, className: "font-semibold text-outflow" };
  if (isIncome) return { text: days === 0 ? "A receber hoje" : `A receber em ${date}`, className: "font-medium text-inflow" };
  if (days === 0) return { text: "Vence hoje", className: "font-semibold text-pending" };
  if (days === 1) return { text: "Vence amanhã", className: "font-semibold text-pending" };
  if (days <= 7) return { text: `Vence em ${days} dias`, className: "font-medium text-pending" };
  return { text: `Vence ${date}`, className: "text-muted" };
}

export function BillsCard({ bills, todayISO }: { bills: Transaction[]; todayISO: string }) {
  const { toggleTransactionStatus } = useFinance();
  const [expanded, setExpanded] = useState(false);
  const pending = bills.filter((b) => b.status === "pending");
  const sumOf = (type: Transaction["type"]) =>
    pending.filter((b) => b.type === type).reduce((sum, b) => sum + b.amountCents, 0);
  const toPayCents = sumOf("expense");
  const toReceiveCents = sumOf("income");
  const visible = expanded ? bills : bills.slice(0, VISIBLE);

  return (
    <section className="card">
      <h2 className="card-title">A pagar e a receber</h2>
      {pending.length > 0 && (
        <p className="mt-1 text-sm text-muted">
          {toPayCents > 0 && <>Falta pagar {formatBRL(toPayCents)}. </>}
          {toReceiveCents > 0 && <>Falta receber {formatBRL(toReceiveCents)}, que só entra na conta quando você marcar.</>}
        </p>
      )}

      {bills.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted">
          Nenhuma conta neste mês. Lance um fixo, como aluguel ou salário, e ele aparece aqui todo mês.
        </p>
      ) : (
        <ul className="mt-2 divide-y divide-line">
          {visible.map((bill) => {
            const due = dueLabel(bill, todayISO);
            const isPaid = bill.status === "paid";
            return (
              <li key={bill.id} className="flex items-center gap-2 py-1.5">
                <button
                  role="checkbox"
                  aria-checked={isPaid}
                  aria-label={`${bill.title}: ${bill.type === "income" ? "recebida" : "paga"}`}
                  onClick={() => toggleTransactionStatus(bill.id)}
                  className="group -ml-2.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
                >
                  <span
                    className={cn(
                      "flex h-6 w-6 items-center justify-center rounded-lg border-2 transition-colors duration-100",
                      isPaid ? "border-inflow bg-inflow text-white" : "border-muted/60 group-hover:border-inflow"
                    )}
                  >
                    {isPaid && <Check className="h-4 w-4" strokeWidth={3} />}
                  </span>
                </button>
                <div className="min-w-0 flex-1">
                  <p className={cn("truncate font-medium", isPaid && "text-muted")}>
                    {bill.title}
                    {bill.totalInstallments ? (
                      <span className="ml-2 text-xs font-normal text-muted">
                        {bill.installmentIndex} de {bill.totalInstallments}
                      </span>
                    ) : null}
                  </p>
                  <p className={cn("text-sm", due.className)}>{due.text}</p>
                </div>
                <p className={cn("shrink-0 font-semibold", isPaid && "text-muted")}>
                  {bill.type === "income" && "+ "}
                  {formatBRL(bill.amountCents)}
                </p>
              </li>
            );
          })}
        </ul>
      )}

      {bills.length > VISIBLE && (
        <button onClick={() => setExpanded((v) => !v)} className="btn mt-2 w-full text-brand hover:bg-brand-tint">
          {expanded ? "Mostrar menos" : `Ver todas as ${bills.length} contas`}
        </button>
      )}
    </section>
  );
}
