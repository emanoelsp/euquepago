"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight, Plus } from "lucide-react";
import { BalanceText } from "@/components/groups/BalanceText";
import { GroupDetail } from "@/components/groups/GroupDetail";
import { NewGroupDialog } from "@/components/groups/NewGroupDialog";
import { PayDialog } from "@/components/groups/PayDialog";
import { useWhatsApp } from "@/components/groups/useWhatsApp";
import { Avatar } from "@/components/ui/Avatar";
import { Note, NoteTotal } from "@/components/ui/Note";
import { useFinance } from "@/context/FinanceContext";
import { myOpenTransfers, type OpenTransfer } from "@/lib/finance/dashboards";
import { paymentState } from "@/lib/finance/paymentState";
import { buildChargeMessage, computeMyPosition } from "@/lib/finance/splitwise";
import { cn, formatBRL, getTodayISO } from "@/lib/utils";

/** Primeiro quem deve e quem cobra; os grupos vêm depois. */
export function RachaView({ groupId }: { groupId?: string }) {
  const { groups } = useFinance();
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const group = groups.find((g) => g.id === groupId);
  if (group) return <GroupDetail key={group.id} group={group} />;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="page-title">É pra Rachar</h1>
        {groups.length > 0 && (
          <button onClick={() => setCreating(true)} className="btn-quiet shrink-0 whitespace-nowrap">
            <Plus className="h-4 w-4" /> Novo grupo
          </button>
        )}
      </div>

      {groups.length === 0 ? (
        <Note className="items-start bg-paper">
          <p className="display text-5xl sm:text-7xl">Quem tá nessa?</p>
          <p className="mt-3 max-w-[40ch] text-pretty text-lg">Viagem, casa, churrasco: crie o grupo, e o app diz quem paga quem.</p>
          <button onClick={() => setCreating(true)} className="btn mt-6 min-h-14 bg-ink px-7 text-base text-white hover:bg-ink-soft">
            Criar o primeiro grupo
          </button>
        </Note>
      ) : (
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
          <OpenAccounts />
          <section className="card">
            <h2 className="card-title">Seus grupos</h2>
            <ul className="mt-2 divide-y divide-line">
              {groups.map((g) => {
                const { receiveCents, oweCents } = computeMyPosition([g]);
                return (
                  <li key={g.id}>
                    <Link
                      href={`/e-pra-rachar?grupo=${g.id}`}
                      className="-mx-2 flex min-h-16 items-center gap-3 rounded-xl px-2 py-2 transition-colors duration-100 hover:bg-surface"
                    >
                      <Avatar name={g.name} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{g.name}</span>
                        <BalanceText netCents={receiveCents - oweCents} className="block text-sm font-semibold" />
                      </span>
                      <ChevronRight className="h-5 w-5 shrink-0 text-muted" aria-hidden="true" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
      )}

      {creating && <NewGroupDialog onClose={() => setCreating(false)} onCreated={(id) => router.push(`/e-pra-rachar?grupo=${id}`)} />}
    </div>
  );
}

/** A nota de todos os grupos juntos: cada pessoa com o botão que resolve. */
function OpenAccounts() {
  const { groups, saveGroupPayment, notify } = useFinance();
  const { send, dialog } = useWhatsApp();
  const [paying, setPaying] = useState<OpenTransfer | null>(null);
  const people = myOpenTransfers(groups);
  const { receiveCents, oweCents } = computeMyPosition(groups);
  const netCents = receiveCents - oweCents;

  const confirm = ({ group, item, name }: OpenTransfer) => {
    if (!item.id) return;
    saveGroupPayment(group.id, {
      ...item.transfer,
      id: item.id,
      dateISO: item.payment?.dateISO ?? getTodayISO(),
      transactionId: item.payment?.transactionId,
    });
    notify({ tone: "success", text: `Pagamento de ${name} confirmado.` });
  };

  return (
    <Note aria-label="Suas contas abertas">
      {people.length > 0 && (
        <ul className="divide-y divide-dashed divide-ink/25">
          {people.map((open) => {
            const { key, name, group, item, netCents: cents } = open;
            const state = paymentState(item.payment);
            const theyOwe = cents > 0;
            return (
              <li key={key} className="flex items-center gap-3 py-2.5">
                {/* No celular o valor vai embaixo do nome: ao lado, cortava quem deve. */}
                <div className="min-w-0 flex-1 sm:grid sm:grid-cols-[1fr_auto] sm:items-center sm:gap-x-3">
                  <p className="truncate font-medium">{theyOwe ? `${name} te deve` : `Você deve a ${name}`}</p>
                  <p className={cn("font-semibold sm:row-span-2", theyOwe ? "text-inflow" : "text-outflow")}>{formatBRL(Math.abs(cents))}</p>
                  <p className="truncate text-sm text-muted">
                    {state === "checked" ? (theyOwe ? "Mandou o comprovante" : `Falta ${name} confirmar`) : group.name}
                  </p>
                </div>
                {theyOwe ? (
                  state === "checked" ? (
                    <button onClick={() => confirm(open)} aria-label={`Recebi de ${name}`} className={ACTION}>
                      Recebi
                    </button>
                  ) : (
                    <button
                      onClick={() => send(group, (ready) => buildChargeMessage(ready, item.transfer, window.location.origin), item.transfer.fromMemberId)}
                      aria-label={`Cobrar ${name} no WhatsApp`}
                      className={ACTION}
                    >
                      Cobrar
                    </button>
                  )
                ) : (
                  state !== "checked" && (
                    <button onClick={() => setPaying(open)} aria-label={`Pagar ${name}`} className={ACTION}>
                      Pagar
                    </button>
                  )
                )}
              </li>
            );
          })}
        </ul>
      )}
      <dl>
        <NoteTotal
          label={netCents > 0 ? "No total, te devem" : netCents < 0 ? "No total, você deve" : "No total"}
          value={netCents === 0 ? "Tudo certo" : formatBRL(Math.abs(netCents))}
        />
      </dl>
      {dialog}
      {paying && <PayDialog group={paying.group} item={paying.item} onClose={() => setPaying(null)} />}
    </Note>
  );
}

const ACTION = "btn w-[4.75rem] shrink-0 bg-paper px-2 text-ink hover:bg-ink hover:text-white";
