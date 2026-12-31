"use client";

import React, { useState } from "react";
import { MailCheck } from "lucide-react";
import { useFinance } from "@/context/FinanceContext";
import { resendConfirmation } from "@/lib/firebase/signIn";

export function ConfirmEmail({ reason = "pra ler notas", onFillByHand }: { reason?: string; onFillByHand?: () => void }) {
  const { user, refreshIdentity } = useFinance();
  const [message, setMessage] = useState<string | null>(null);
  const [waiting, setWaiting] = useState(false);

  const run = async (action: () => Promise<string | null>) => {
    setWaiting(true);
    setMessage(await action());
    setWaiting(false);
  };

  return (
    <section className="card py-10 text-center">
      <MailCheck className="mx-auto h-8 w-8 text-brand" aria-hidden="true" />
      <h2 className="mt-4 card-title">Confirme seu e-mail {reason}</h2>
      <p className="mx-auto mt-1 max-w-[40ch] text-pretty text-muted">
        Mandamos um link pra <strong className="break-words font-semibold text-ink">{user?.email}</strong>. Se não
        achar, veja no spam.
      </p>
      {message && (
        <p role="status" className="mx-auto mt-4 max-w-sm rounded-xl bg-brand-tint px-4 py-3 text-sm font-medium">
          {message}
        </p>
      )}
      <div className="mx-auto mt-6 flex max-w-xs flex-col gap-2">
        <button
          disabled={waiting}
          onClick={() =>
            run(async () => ((await refreshIdentity()) ? null : "Ainda não vimos a confirmação. Abra o link do e-mail e volte aqui."))
          }
          className="btn-primary"
        >
          Já confirmei
        </button>
        <button
          disabled={waiting}
          onClick={() => run(async () => (user && (await resendConfirmation(user))) || "Enviamos um novo link.")}
          className="btn-quiet"
        >
          Enviar de novo
        </button>
        {onFillByHand && (
          <button onClick={onFillByHand} className="btn text-brand hover:bg-brand-tint">
            Preencher à mão
          </button>
        )}
      </div>
    </section>
  );
}
