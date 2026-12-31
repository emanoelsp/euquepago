"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ConfirmEmail } from "@/components/ConfirmEmail";
import { InviteList } from "@/components/InviteList";
import { PhoneCode } from "@/components/PhoneCode";
import { SignInOptions } from "@/components/SignIn";
import { useFinance } from "@/context/FinanceContext";
import { isPhoneEnabled } from "@/lib/firebase/signIn";
import type { GroupInvite } from "@/lib/storage/groupStore";

const STORAGE_KEY = "euquepago_convite";
const PRIMARY = "btn min-h-14 w-full bg-ink text-base text-white hover:bg-ink-soft";
const SECONDARY = "btn min-h-14 w-full border-2 border-ink text-base text-ink hover:bg-ink hover:text-white";

/** O código vem depois do #. Sai do endereço ao abrir e fica só nesta aba, para sobreviver ao login. */
function takeInviteId(): string {
  const fromLink = window.location.hash.slice(1);
  if (fromLink) {
    sessionStorage.setItem(STORAGE_KEY, fromLink);
    window.history.replaceState(null, "", window.location.pathname);
  }
  return sessionStorage.getItem(STORAGE_KEY) ?? "";
}

export default function ConvitePage() {
  const { status, user, myContacts, groups, invites, userName, reloadAccount, readInvite, joinGroup } = useFinance();
  const router = useRouter();
  const [inviteId, setInviteId] = useState<string | null>(null);
  const [invite, setInvite] = useState<GroupInvite | "missing" | "offline" | null>(null);
  const [attempt, setAttempt] = useState(0);
  const canRead = user !== null && myContacts.length > 0 && Boolean(inviteId);

  useEffect(() => setInviteId(takeInviteId()), []);

  useEffect(() => {
    if (!canRead || !inviteId) return;
    let cancelled = false;
    setInvite(null);
    readInvite(inviteId).then(
      (found) => !cancelled && setInvite(found ?? "missing"),
      (err) => {
        console.error("Erro ao abrir o convite:", err);
        if (!cancelled) setInvite("offline");
      }
    );
    return () => {
      cancelled = true;
    };
  }, [canRead, inviteId, attempt, readInvite]);

  const found = invite && typeof invite === "object" ? invite : null;
  const isMember = found !== null && groups.some((g) => g.id === found.groupId);
  useEffect(() => {
    if (!isMember || !found) return;
    sessionStorage.removeItem(STORAGE_KEY);
    router.replace(`/e-pra-rachar?grupo=${found.groupId}`);
  }, [isMember, found, router]);

  const content = () => {
    if (inviteId === null || status === "loading") return <Waiting />;
    if (!inviteId) return <Message title="Cadê o convite?" text="Abra de novo o link que mandaram pra você." />;
    if (!user) {
      return (
        <div className="rounded-2xl bg-white p-5 sm:p-7">
          <h1 className="page-title">Chamaram você pra rachar</h1>
          <p className="mb-5 mt-2 text-muted">Entre ou crie sua conta pra ver o grupo.</p>
          <SignInOptions />
        </div>
      );
    }
    if (myContacts.length === 0) {
      if (user.email && !user.emailVerified) return <ConfirmEmail reason="pra entrar no grupo" />;
      return (
        <div className="rounded-2xl bg-white p-5 sm:p-7">
          <h1 className="page-title">Falta um contato</h1>
          <p className="mb-5 mt-2 text-muted">Sua conta não tem e-mail confirmado nem celular, e é por ele que você entra no grupo.</p>
          {isPhoneEnabled && <PhoneCode purpose="link" onDone={() => void reloadAccount()} />}
        </div>
      );
    }
    if (invite === "missing") return <Message title="Este link não vale mais" text="Ele vence em 7 dias ou quando trocam por outro. Peça um novo pra quem chamou você." />;
    if (invite === "offline") {
      return (
        <Message title="Sem conexão" text="Não deu pra abrir o convite.">
          <button onClick={() => setAttempt((n) => n + 1)} className={PRIMARY}>
            Tentar de novo
          </button>
        </Message>
      );
    }
    if (!found || isMember || status !== "ready") return <Waiting />;
    if (invites.some((g) => g.id === found.groupId)) return <InviteList />;
    return <Join key={found.id} invite={found} name={userName ?? ""} onJoin={joinGroup} />;
  };

  return <main className="flex min-h-dvh items-center justify-center bg-brand p-4">{<div className="w-full max-w-md">{content()}</div>}</main>;
}

/** Um toque no próprio nome entra no grupo. */
function Join({
  invite,
  name,
  onJoin,
}: {
  invite: GroupInvite;
  name: string;
  onJoin: (invite: GroupInvite, who: { memberId: string } | { name: string }) => Promise<string | null>;
}) {
  const [isNew, setIsNew] = useState(invite.people.length === 0);
  const [newName, setNewName] = useState(name);
  const [waiting, setWaiting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Deu certo: o grupo chega pela escuta e a página leva para ele.
  const join = async (who: { memberId: string } | { name: string }) => {
    setWaiting(true);
    const problem = await onJoin(invite, who);
    setError(problem);
    if (problem) setWaiting(false);
  };

  return (
    <div className="receipt bg-paper px-6 pb-12 pt-6">
      <p className="font-semibold">{invite.inviterName} chamou você</p>
      <h1 className="display mt-1 break-words text-6xl">{invite.groupName}</h1>
      <div className="mt-5 space-y-2 border-t-2 border-dashed border-ink/40 pt-5">
        {isNew ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (newName.trim()) void join({ name: newName.trim() });
            }}
            className="space-y-3"
          >
            <label htmlFor="join-name" className="label">
              Seu nome no grupo
            </label>
            <input id="join-name" required maxLength={120} autoComplete="name" value={newName} onChange={(e) => setNewName(e.target.value)} className="field" />
            <button type="submit" disabled={waiting || !newName.trim()} className={PRIMARY}>
              {waiting ? "Entrando…" : "Entrar no racha"}
            </button>
          </form>
        ) : (
          <>
            <p className="pb-1 font-semibold">Quem é você?</p>
            {invite.people.map((person) => (
              <button key={person.id} disabled={waiting} onClick={() => join({ memberId: person.id })} className={PRIMARY}>
                {person.name}
              </button>
            ))}
            <button disabled={waiting} onClick={() => setIsNew(true)} className={SECONDARY}>
              Não estou na lista
            </button>
          </>
        )}
        {error && (
          <p role="alert" className="rounded-xl bg-white px-4 py-3 text-sm font-medium text-outflow">
            {error}
          </p>
        )}
        <Link
          href="/inicio"
          onClick={() => sessionStorage.removeItem(STORAGE_KEY)}
          className="flex min-h-11 items-center justify-center text-sm font-semibold underline underline-offset-4"
        >
          Agora não
        </Link>
      </div>
    </div>
  );
}

function Message({ title, text, children }: { title: string; text: string; children?: React.ReactNode }) {
  return (
    <div className="receipt bg-paper px-6 pb-12 pt-6">
      <h1 className="display text-5xl">{title}</h1>
      <p className="mt-3 text-pretty">{text}</p>
      <div className="mt-6 space-y-2">
        {children}
        <Link href="/inicio" className={SECONDARY}>
          Ir pro app
        </Link>
      </div>
    </div>
  );
}

const Waiting = () => <div role="status" aria-label="Abrindo o convite" className="skeleton h-80" />;
