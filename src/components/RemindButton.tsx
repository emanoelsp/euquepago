"use client";

import React from "react";
import { CalendarPlus } from "lucide-react";
import { useFinance } from "@/context/FinanceContext";
import type { Bill } from "@/lib/finance/bills";
import { buildBillsCalendar } from "@/lib/finance/calendar";
import { cn, downloadFile } from "@/lib/utils";

/** Põe os vencimentos na agenda do celular, que avisa mesmo com o app fechado. */
export function RemindButton({ bills, todayISO, className }: { bills: Bill[]; todayISO: string; className?: string }) {
  const { notify } = useFinance();
  const upcoming = bills.filter((b) => b.type === "expense" && b.status === "pending" && b.dateISO >= todayISO);
  if (upcoming.length === 0) return null;
  return (
    <button
      onClick={() => {
        downloadFile("contas-a-pagar.ics", buildBillsCalendar(upcoming), "text/calendar;charset=utf-8");
        notify({ tone: "success", text: "Abra o arquivo e confirme na agenda. Ela avisa às 9h de cada vencimento." });
      }}
      className={cn("btn-quiet", className)}
    >
      <CalendarPlus className="h-4 w-4" /> Pôr na agenda do celular
    </button>
  );
}
