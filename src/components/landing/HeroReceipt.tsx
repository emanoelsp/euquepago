"use client";

import React, { useState } from "react";
import { Minus, Plus } from "lucide-react";
import { ReceiptPaper } from "@/components/ReceiptPaper";
import { RachaToggle } from "@/components/ui/RachaToggle";
import { splitEquallyCents } from "@/lib/finance/splitwise";
import { RECEIPT } from "@/lib/landingExample";
import { formatBRL } from "@/lib/utils";

const MIN_PEOPLE = 2;
const MAX_PEOPLE = 10;

function describeShares(people: number): { each: string; detail: string } {
  const shares = splitEquallyCents(RECEIPT.totalCents, Array.from({ length: people }, (_, i) => String(i)));
  const lowest = shares[shares.length - 1].amountCents;
  const higher = shares.filter((s) => s.amountCents > lowest).length;
  return {
    each: formatBRL(lowest),
    detail: higher === 0 ? "para cada um" : `para cada um, e ${higher} ${higher === 1 ? "paga" : "pagam"} 1 centavo a mais`,
  };
}

export function HeroReceipt() {
  const [isSplit, setIsSplit] = useState(false);
  const [people, setPeople] = useState(4);
  const { each, detail } = describeShares(people);

  return (
    <ReceiptPaper className="mx-auto lg:rotate-2">
      <RachaToggle label="Quem paga a conta?" isSplit={isSplit} onChange={setIsSplit} className="mt-6" />

      <div className="mt-5 flex min-h-[8.5rem] flex-col justify-between">
        <div aria-live="polite">
          <p key={isSplit ? people : 0} className="receipt-total display text-6xl sm:text-7xl">
            {isSplit ? each : formatBRL(RECEIPT.totalCents)}
          </p>
          <p className="mt-1 text-sm font-medium">{isSplit ? detail : "nas suas despesas pessoais, em Lazer"}</p>
        </div>
        {isSplit && (
          <div className="mt-3 flex items-center gap-2">
            <button
              onClick={() => setPeople(people - 1)}
              disabled={people === MIN_PEOPLE}
              aria-label="Tirar uma pessoa"
              className="flex h-11 w-11 items-center justify-center rounded-xl border-2 border-ink disabled:opacity-40"
            >
              <Minus className="h-5 w-5" />
            </button>
            <p className="min-w-24 text-center font-bold">{people} pessoas</p>
            <button
              onClick={() => setPeople(people + 1)}
              disabled={people === MAX_PEOPLE}
              aria-label="Pôr mais uma pessoa"
              className="flex h-11 w-11 items-center justify-center rounded-xl border-2 border-ink disabled:opacity-40"
            >
              <Plus className="h-5 w-5" />
            </button>
          </div>
        )}
      </div>
    </ReceiptPaper>
  );
}
