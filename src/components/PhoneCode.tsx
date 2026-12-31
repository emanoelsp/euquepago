"use client";

import React, { useRef, useState } from "react";
import { formatContact, normalizePhone } from "@/lib/contact";
import { getFirebaseServices } from "@/lib/firebase/client";
import { sendSmsCode, type SmsCheck } from "@/lib/firebase/signIn";

const CODE_LENGTH = 6;

/** Celular, código do SMS e pronto: o sexto número já confirma. */
export function PhoneCode({ purpose, phone, onDone }: { purpose: "signIn" | "link" | "confirm"; phone?: string; onDone: () => void }) {
  const [text, setText] = useState(phone ? formatContact(phone) : "");
  const [check, setCheck] = useState<SmsCheck | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [waiting, setWaiting] = useState(false);
  const robotCheck = useRef<HTMLDivElement>(null);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    const { auth } = getFirebaseServices();
    const number = phone ?? normalizePhone(text);
    if (!number) return setError("Confira o celular: DDD e nove dígitos.");
    if (!auth || !robotCheck.current) return;
    setError(null);
    setWaiting(true);
    const sent = await sendSmsCode(auth, purpose, number, robotCheck.current);
    setWaiting(false);
    setCheck(sent.check);
    setError(sent.error);
  };

  const type = async (value: string) => {
    const digits = value.replace(/\D/g, "").slice(0, CODE_LENGTH);
    setCode(digits);
    if (digits.length < CODE_LENGTH || !check || waiting) return;
    setError(null);
    setWaiting(true);
    const problem = await check.confirm(digits);
    setWaiting(false);
    if (!problem) return onDone();
    setError(problem);
    setCode("");
  };

  return (
    <div className="space-y-3">
      {error && (
        <p role="alert" className="rounded-xl bg-outflow-tint px-4 py-3 text-sm font-medium text-outflow">
          {error}
        </p>
      )}
      {check ? (
        <div>
          <label htmlFor="sms-code" className="label">
            Código que chegou por SMS
          </label>
          <input
            id="sms-code"
            autoFocus
            inputMode="numeric"
            autoComplete="one-time-code"
            placeholder="000000"
            readOnly={waiting}
            value={code}
            onChange={(e) => void type(e.target.value)}
            className="display w-full rounded-xl border border-line bg-white px-4 py-3 text-center text-5xl tracking-widest placeholder:text-muted/50 focus-visible:border-brand"
          />
          <button
            type="button"
            onClick={() => {
              setCheck(null);
              setCode("");
              setError(null);
            }}
            className="mt-1 min-h-11 text-sm font-semibold text-brand underline-offset-4 hover:underline"
          >
            Não chegou? Mandar de novo
          </button>
        </div>
      ) : (
        <form onSubmit={send} className="space-y-3">
          <div>
            <label htmlFor="phone" className="label">
              Celular com DDD
            </label>
            <input
              id="phone"
              type="tel"
              autoComplete="tel"
              required
              readOnly={phone !== undefined}
              placeholder="(11) 98888-7777"
              value={text}
              onChange={(e) => setText(e.target.value)}
              className="field"
            />
          </div>
          <button type="submit" disabled={waiting} className="btn-primary min-h-14 w-full text-base">
            {waiting ? "Um instante…" : "Receber código"}
          </button>
        </form>
      )}
      <div ref={robotCheck} />
    </div>
  );
}
