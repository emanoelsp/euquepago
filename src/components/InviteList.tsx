"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { useFinance } from "@/context/FinanceContext";
import type { SplitGroup } from "@/types/finance";

/** Convites de grupo, cada um com a resposta em um toque. */
export function InviteList({ onAnswer }: { onAnswer?: () => void }) {
  const { invites, answerInvite } = useFinance();
  const router = useRouter();

  const answer = (invite: SplitGroup, accepts: boolean) => {
    answerInvite(invite, accepts);
    onAnswer?.();
    if (accepts) router.push(`/e-pra-rachar?grupo=${invite.id}`);
  };

  return (
    <ul className="space-y-3">
      {invites.map((invite) => (
        <li key={invite.id} className="receipt bg-paper px-5 pb-8 pt-4">
          <p className="text-sm font-semibold">{invite.members.find((m) => m.id === invite.ownerMemberId)?.name ?? "Alguém"} chamou você</p>
          <p className="display mt-1 break-words text-4xl">{invite.name}</p>
          <div className="mt-4 flex gap-2">
            <button onClick={() => answer(invite, true)} aria-label={`Entrar no grupo ${invite.name}`} className="btn min-h-12 flex-1 bg-ink text-white hover:bg-ink-soft">
              Entrar
            </button>
            <button onClick={() => answer(invite, false)} aria-label={`Recusar o grupo ${invite.name}`} className="btn min-h-12 border-2 border-ink text-ink hover:bg-ink hover:text-white">
              Recusar
            </button>
          </div>
        </li>
      ))}
    </ul>
  );
}
