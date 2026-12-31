"use client";

import React, { useState } from "react";
import { Bell } from "lucide-react";
import { BillList } from "@/components/BillList";
import { InviteList } from "@/components/InviteList";
import { RemindButton } from "@/components/RemindButton";
import { Dialog } from "@/components/ui/Dialog";
import { useFinance } from "@/context/FinanceContext";
import { dueSoon } from "@/lib/finance/bills";
import { cn, getTodayISO } from "@/lib/utils";

/** O sino: convites e contas vencendo, com o botão que resolve cada um. */
export function NoticesButton({ className, children }: { className?: string; children?: React.ReactNode }) {
  const { invites, transactions, cards } = useFinance();
  const [open, setOpen] = useState(false);
  const todayISO = getTodayISO();
  const bills = dueSoon(transactions, cards, todayISO);
  const count = invites.length + bills.length;

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        aria-label={count === 0 ? "Avisos" : `Avisos: ${count} ${count === 1 ? "novo" : "novos"}`}
        className={className}
      >
        <span className="relative">
          <Bell className="h-5 w-5" />
          {count > 0 && (
            <span className="absolute -right-2 -top-2 flex h-[1.125rem] min-w-[1.125rem] items-center justify-center rounded-full bg-paper px-1 text-[11px] font-bold leading-none text-ink">
              {count > 9 ? "9+" : count}
            </span>
          )}
        </span>
        {children}
      </button>
      {open && (
        <Dialog title="Avisos" onClose={() => setOpen(false)}>
          <div className={cn("text-ink", count > 0 && "space-y-6")}>
            {count === 0 && <p className="py-6 text-center font-semibold">Nada vencendo e nenhum convite.</p>}
            {invites.length > 0 && <InviteList onAnswer={() => setOpen(false)} />}
            {bills.length > 0 && (
              <section>
                <h3 className="font-semibold">Vence até a semana que vem</h3>
                <div className="mt-1">
                  <BillList bills={bills} todayISO={todayISO} />
                </div>
                <RemindButton bills={bills} todayISO={todayISO} className="mt-3 w-full" />
              </section>
            )}
          </div>
        </Dialog>
      )}
    </>
  );
}
