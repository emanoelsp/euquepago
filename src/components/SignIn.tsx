"use client";

import React, { useState } from "react";
import { LogIn, Smartphone } from "lucide-react";
import { PhoneCode } from "@/components/PhoneCode";
import { Dialog } from "@/components/ui/Dialog";
import { useFinance } from "@/context/FinanceContext";
import { APP_SLOGAN } from "@/lib/brand";
import { isFacebookEnabled, isPhoneEnabled, type SignInRequest } from "@/lib/firebase/signIn";
import { cn } from "@/lib/utils";

export function SignInOptions() {
  const { signIn, resetPassword, notify } = useFinance();
  const [byPhone, setByPhone] = useState(false);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [waiting, setWaiting] = useState(false);

  const enter = async (request: SignInRequest) => {
    setError(null);
    setInfo(null);
    setWaiting(true);
    const problem = await signIn(request);
    setWaiting(false);
    setError(problem);
    if (!problem && request.method === "create") {
      notify({ tone: "success", text: `Conta criada. Mandamos um link de confirmação pra ${request.email}.` });
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const credentials = { email: email.trim(), password };
    void enter(creating ? { method: "create", name: name.trim(), ...credentials } : { method: "password", ...credentials });
  };

  const handleReset = async () => {
    setInfo(null);
    if (!email.trim()) {
      setError("Escreva seu e-mail acima pra receber o link de nova senha.");
      return;
    }
    const problem = await resetPassword(email.trim());
    setError(problem);
    if (!problem) setInfo("Se houver conta com este e-mail, o link pra criar uma nova senha chega em instantes.");
  };

  if (byPhone) {
    return (
      <div>
        {/* Entrou: a tela troca sozinha quando a conta abre. */}
        <PhoneCode purpose="signIn" onDone={() => {}} />
        <button onClick={() => setByPhone(false)} className="btn mt-2 w-full text-brand hover:bg-brand-tint">
          Entrar de outro jeito
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        {isPhoneEnabled && (
          <button onClick={() => setByPhone(true)} disabled={waiting} className="btn-quiet w-full">
            <Smartphone className="h-5 w-5" /> Entrar com celular
          </button>
        )}
        <button onClick={() => enter({ method: "google" })} disabled={waiting} className="btn-quiet w-full">
          <GoogleLogo /> Entrar com Google
        </button>
        {isFacebookEnabled && (
          <button onClick={() => enter({ method: "facebook" })} disabled={waiting} className="btn-quiet w-full">
            <FacebookLogo /> Entrar com Facebook
          </button>
        )}
      </div>

      <p className="text-center text-sm text-muted">ou com seu e-mail</p>

      {error && (
        <p role="alert" className="rounded-xl bg-outflow-tint px-4 py-3 text-sm font-medium text-outflow">
          {error}
        </p>
      )}
      {info && (
        <p role="status" className="rounded-xl bg-inflow-tint px-4 py-3 text-sm font-medium text-inflow">
          {info}
        </p>
      )}

      <form onSubmit={handleSubmit} className="space-y-3">
        {creating && (
          <div>
            <label htmlFor="signin-name" className="label">
              Seu nome
            </label>
            <input
              id="signin-name"
              required
              maxLength={80}
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="field"
            />
          </div>
        )}
        <div>
          <label htmlFor="signin-email" className="label">
            E-mail
          </label>
          <input
            id="signin-email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="field"
          />
        </div>
        <div>
          <label htmlFor="signin-password" className="label">
            Senha {creating && <span className="font-normal text-muted">(mínimo de 8 caracteres)</span>}
          </label>
          <input
            id="signin-password"
            type="password"
            required
            minLength={creating ? 8 : undefined}
            autoComplete={creating ? "new-password" : "current-password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="field"
          />
        </div>
        <button type="submit" disabled={waiting} className="btn-primary w-full">
          {waiting ? "Um instante…" : creating ? "Criar conta" : "Entrar com e-mail"}
        </button>
      </form>

      <div className="flex flex-wrap justify-between gap-x-4 text-sm font-semibold text-brand">
        <button
          onClick={() => {
            setCreating(!creating);
            setError(null);
            setInfo(null);
          }}
          className="min-h-11 underline-offset-4 hover:underline"
        >
          {creating ? "Já tenho conta" : "Criar conta com e-mail"}
        </button>
        {!creating && (
          <button onClick={handleReset} className="min-h-11 underline-offset-4 hover:underline">
            Esqueci a senha
          </button>
        )}
      </div>
    </div>
  );
}

export function SignInButton({ className }: { className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)} className={cn("btn-primary", className)}>
        <LogIn className="h-4 w-4" /> Entrar
      </button>
      {open && (
        <Dialog title="Entrar" onClose={() => setOpen(false)}>
          <p className="font-semibold">{APP_SLOGAN}</p>
          <p className="mb-5 mt-1 text-muted">Seus lançamentos ficam na nuvem e aparecem em todos os seus aparelhos.</p>
          <SignInOptions />
        </Dialog>
      )}
    </>
  );
}

function GoogleLogo() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
      <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5a5.500 5.500 0 0 1-2.400 3.600v3h3.900c2.300-2.100 3.500-5.200 3.500-8.800z" />
      <path fill="#34A853" d="M12 24c3.200 0 6-1.100 8-2.900l-3.900-3c-1.100.7-2.500 1.200-4.100 1.200-3.100 0-5.800-2.100-6.700-5H1.300v3.100A12 12 0 0 0 12 24z" />
      <path fill="#FBBC05" d="M5.300 14.300a7.200 7.200 0 0 1 0-4.600V6.600h-4a12 12 0 0 0 0 10.800l4-3.100z" />
      <path fill="#EA4335" d="M12 4.800c1.800 0 3.300.6 4.600 1.800l3.400-3.400A12 12 0 0 0 1.300 6.600l4 3.100c.9-2.900 3.600-4.900 6.700-4.900z" />
    </svg>
  );
}

function FacebookLogo() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
      <circle cx="12" cy="12" r="12" fill="#0866FF" />
      <path fill="#fff" d="M16.700 15.500l.5-3.500h-3.300V9.800c0-1 .5-1.900 1.900-1.900h1.500V4.900s-1.400-.2-2.700-.2c-2.700 0-4.500 1.700-4.500 4.700V12H7.100v3.500h3V24h3.800v-8.500h2.800z" />
    </svg>
  );
}
