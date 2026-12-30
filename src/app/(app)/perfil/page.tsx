"use client";

import React from "react";
import { DeleteAccount } from "@/components/DeleteAccount";
import { SignInButton } from "@/components/SignIn";
import { useFinance } from "@/context/FinanceContext";
import { downloadBackup } from "@/lib/backup";

const PROVIDERS: Record<string, string> = {
  "google.com": "Google",
  "facebook.com": "Facebook",
  password: "e-mail e senha",
};

export default function PerfilPage() {
  const { user, firebaseConfigured, identityConfirmed, logout, categories, recurrences, transactions, groups, cards } = useFinance();

  if (!user) {
    return (
      <div className="space-y-6">
        <h1 className="page-title">Perfil</h1>
        <section className="card">
          <h2 className="card-title">Você está usando sem conta</h2>
          <p className="mt-2 max-w-[60ch] text-pretty text-muted">
            {firebaseConfigured
              ? "Seus dados estão só neste aparelho. Entre pra guardar na nuvem e usar em outros aparelhos."
              : "Seus dados estão só neste aparelho. O login ainda não foi configurado neste ambiente."}
          </p>
          {firebaseConfigured && <SignInButton className="mt-5" />}
        </section>
      </div>
    );
  }

  const details = [
    { label: "Nome", value: user.displayName ?? "Sem nome" },
    { label: "E-mail", value: user.email ?? "Sem e-mail" },
    { label: "Você entra com", value: user.providerData.map((p) => PROVIDERS[p.providerId] ?? p.providerId).join(" e ") },
    { label: "Seus dados", value: "Guardados na nuvem" },
  ];

  return (
    <div className="space-y-6">
      <h1 className="page-title">Perfil</h1>
      <section className="card">
        <dl className="divide-y divide-line">
          {details.map(({ label, value }) => (
            <div key={label} className="flex flex-wrap justify-between gap-x-6 py-3">
              <dt className="text-muted">{label}</dt>
              <dd className="min-w-0 break-words font-semibold">{value}</dd>
            </div>
          ))}
        </dl>
        {!identityConfirmed && (
          <p className="mt-3 rounded-xl bg-pending-tint px-4 py-3 text-sm font-medium text-pending">
            Falta confirmar seu e-mail. Abra Ler nota pra receber o link de novo.
          </p>
        )}
        <button onClick={logout} className="btn-quiet mt-4">
          Sair
        </button>
      </section>
      <DeleteAccount onDownloadCopy={() => downloadBackup({ categories, recurrences, transactions, groups, cards })} />
    </div>
  );
}
