"use client";

import React, { useState } from "react";
import { DeleteAccount } from "@/components/DeleteAccount";
import { InviteList } from "@/components/InviteList";
import { NameDialog } from "@/components/NameDialog";
import { PhoneCode } from "@/components/PhoneCode";
import { SignInButton } from "@/components/SignIn";
import { useFinance } from "@/context/FinanceContext";
import { Dialog } from "@/components/ui/Dialog";
import { formatContact } from "@/lib/contact";
import { canRemovePhone, isPhoneEnabled, removePhone } from "@/lib/firebase/signIn";
import { downloadBackup } from "@/lib/backup";

const PROVIDERS: Record<string, string> = {
  "google.com": "Google",
  "facebook.com": "Facebook",
  password: "e-mail e senha",
  phone: "celular",
};

export default function PerfilPage() {
  const { user, userName, invites, reloadAccount, notify, firebaseConfigured, identityConfirmed, logout, categories, recurrences, transactions, groups, cards } = useFinance();

  const [dialog, setDialog] = useState<"name" | "phone" | null>(null);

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
    { label: "Nome", value: userName ?? "Sem nome" },
    { label: "E-mail", value: user.email ?? "Sem e-mail" },
    { label: "Celular", value: user.phoneNumber ? formatContact(user.phoneNumber) : "Sem celular" },
    { label: "Você entra com", value: user.providerData.map((p) => PROVIDERS[p.providerId] ?? p.providerId).join(" e ") },
    { label: "Seus dados", value: "Guardados na nuvem" },
  ];

  return (
    <div className="space-y-6">
      <h1 className="page-title">Perfil</h1>
      {invites.length > 0 && <InviteList />}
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
        <div className="mt-4 flex flex-wrap gap-2">
          {isPhoneEnabled && !user.phoneNumber && (user.emailVerified || !user.email) && (
            <button onClick={() => setDialog("phone")} className="btn-primary">
              Pôr meu celular
            </button>
          )}
          {canRemovePhone(user) && (
            <button
              onClick={async () => {
                if (!window.confirm("Tirar o celular da conta? Você deixa de entrar com ele e de ver os grupos em que foi chamado por ele.")) return;
                const problem = await removePhone(user);
                if (!problem) await reloadAccount();
                notify(problem ? { tone: "error", text: problem } : { tone: "success", text: "Celular tirado da conta." });
              }}
              className="btn-quiet"
            >
              Tirar celular
            </button>
          )}
          <button onClick={() => setDialog("name")} className="btn-quiet">
            Mudar nome
          </button>
          <button onClick={logout} className="btn-quiet">
            Sair
          </button>
        </div>
      </section>
      {dialog === "name" && <NameDialog onClose={() => setDialog(null)} />}
      {dialog === "phone" && (
        <Dialog title="Pôr meu celular" onClose={() => setDialog(null)}>
          <p className="mb-4 text-muted">Você passa a entrar com ele, e os amigos chamam você pro racha pelo número.</p>
          <PhoneCode
            purpose="link"
            onDone={() => {
              setDialog(null);
              void reloadAccount();
              notify({ tone: "success", text: "Celular confirmado." });
            }}
          />
        </Dialog>
      )}
      <DeleteAccount onDownloadCopy={() => downloadBackup({ categories, recurrences, transactions, groups, cards })} />
    </div>
  );
}
