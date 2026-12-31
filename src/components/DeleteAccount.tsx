"use client";

import React, { useState } from "react";
import { PhoneCode } from "@/components/PhoneCode";
import { Dialog } from "@/components/ui/Dialog";
import { useFinance } from "@/context/FinanceContext";
import { identityProof } from "@/lib/firebase/signIn";

export function DeleteAccount({ onDownloadCopy }: { onDownloadCopy: () => void }) {
  const { user, deleteAccount } = useFinance();
  const [open, setOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [password, setPassword] = useState("");
  const proof = user && identityProof(user);
  const needsPassword = proof === "password";
  const [error, setError] = useState<string | null>(null);

  const handleDelete = async () => {
    setError(null);
    setDeleting(true);
    setError(await deleteAccount(password));
    setDeleting(false);
  };

  return (
    <section className="card">
      <h2 className="font-semibold">Excluir conta</h2>
      <p className="mt-1 text-sm text-muted">Apaga a sua conta e tudo que está guardado nela.</p>
      <button onClick={() => setOpen(true)} className="btn -ml-4 mt-2 text-outflow hover:bg-outflow-tint">
        Excluir minha conta e meus dados
      </button>

      {open && (
        <Dialog title="Excluir sua conta?" onClose={() => setOpen(false)}>
          <p>
            Lançamentos, categorias e os grupos que você criou serão apagados da nuvem e deste aparelho.{" "}
            <strong>Não dá para desfazer.</strong>
          </p>
          <p className="mt-2 text-muted">{needsPassword
              ? "Para confirmar que é você, digite sua senha."
              : proof === "phone"
                ? "Para confirmar que é você, vamos mandar um código por SMS. Digitou o código, a conta é excluída."
              : "Para confirmar que é você, vamos pedir seu login mais uma vez."}
          </p>
          {needsPassword && (
            <div className="mt-4">
              <label htmlFor="delete-password" className="label">
                Senha
              </label>
              <input
                id="delete-password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="field"
              />
            </div>
          )}
          {error && (
            <p role="alert" className="mt-4 rounded-xl bg-outflow-tint px-4 py-3 text-sm font-medium text-outflow">
              {error}
            </p>
          )}
          <div className="mt-5 flex flex-col gap-2">
            <button onClick={onDownloadCopy} disabled={deleting} className="btn-quiet">
              Baixar uma cópia antes
            </button>
            {proof === "phone" && !deleting && <PhoneCode purpose="confirm" phone={user?.phoneNumber ?? ""} onDone={() => void handleDelete()} />}
            {proof !== "phone" && <button onClick={handleDelete} disabled={deleting || (needsPassword && !password)} className="btn bg-outflow text-white hover:bg-outflow/90">
              {deleting ? "Excluindo…" : "Excluir para sempre"}
            </button>}
          </div>
        </Dialog>
      )}
    </section>
  );
}
