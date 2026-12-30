"use client";

import React, { useId, useState } from "react";
import { FileUp, LoaderCircle } from "lucide-react";
import { useFinance } from "@/context/FinanceContext";
import { paymentReceiptProblems, type TransferStatus } from "@/lib/finance/settlement";
import { imageToJpegDataUrl } from "@/lib/image";
import { formatBRL, getTodayISO } from "@/lib/utils";
import type { PaymentReading, SplitGroup } from "@/types/finance";

/** O leitor falhou do nosso lado: o envio vale, e quem recebe confere. */
const READER_DOWN = "O leitor não conseguiu conferir agora.";

/** Quem deve envia o comprovante; o Gemini lê, e as regras de `paymentReceiptProblems` decidem se bate. */
export function PaymentProof({ group, item }: { group: SplitGroup; item: TransferStatus & { id: string } }) {
  const { user, saveGroupPayment, notify } = useFinance();
  const inputId = useId();
  const [reading, setReading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { id, transfer, payment } = item;
  const receiver = group.members.find((m) => m.id === transfer.toMemberId);

  const send = async (file: File) => {
    setError(null);
    setReading(true);
    try {
      const dataUrl = await imageToJpegDataUrl(file).catch(() => {
        throw new Error("Não consegui abrir o arquivo. Envie uma foto ou um print do comprovante.");
      });
      const res = await fetch("/api/ocr/payment", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${await user?.getIdToken()}` },
        body: JSON.stringify({ imageBase64: dataUrl.split(",")[1], mimeType: "image/jpeg" }),
      });
      const data = await res.json().catch(() => null);
      const isReaderDown = res.status >= 500 || res.status === 429;
      if (!res.ok && !isReaderDown) throw new Error(data?.error ?? "Não foi possível enviar agora.");

      const proof = isReaderDown ? null : (data as PaymentReading);
      const reasons = proof ? paymentReceiptProblems(proof, transfer, group, getTodayISO()) : [READER_DOWN];
      if (payment?.contested) reasons.unshift("Quem recebe tinha dito que não recebeu.");
      const isChecked = reasons.length === 0;
      // Sem acesso ao grupo, quem recebe não tem como confirmar: vale a conferência.
      const isPaid = isChecked && !receiver?.hasAccess;
      saveGroupPayment(group.id, {
        id,
        ...transfer,
        dateISO: proof?.dateISO || getTodayISO(),
        status: isPaid ? "paid" : "pending",
        via: "receipt",
        contested: payment?.contested,
        reasons: isChecked ? undefined : reasons.slice(0, 6),
        transactionId: proof?.transactionId || undefined,
      });
      notify({
        tone: "success",
        text: isPaid
          ? `Comprovante conferido: ${formatBRL(transfer.amountCents)} para ${receiver?.name}, pago.`
          : isChecked
            ? `Comprovante conferido. Falta ${receiver?.name} confirmar que recebeu.`
            : `Comprovante enviado. Fica pendente até ${receiver?.name} confirmar.`,
      });
    } catch (err) {
      setError(err instanceof TypeError ? "Sem conexão para enviar o comprovante." : (err as Error).message);
    } finally {
      setReading(false);
    }
  };

  return (
    <div>
      <input
        id={inputId}
        type="file"
        accept="image/*"
        disabled={reading}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void send(file);
        }}
        className="peer sr-only"
      />
      <label
        htmlFor={inputId}
        className="btn-primary cursor-pointer peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand peer-disabled:cursor-wait peer-disabled:opacity-60"
      >
        {reading ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <FileUp className="h-4 w-4" />}
        {reading ? "Conferindo o comprovante" : payment ? "Enviar outro comprovante" : "Enviar comprovante"}
      </label>
      {error && (
        <p role="alert" className="mt-2 text-sm text-outflow">
          {error}
        </p>
      )}
    </div>
  );
}
