"use client";

import React, { useEffect, useRef, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, Camera, ImageUp, Pencil, RotateCcw, ScanLine } from "lucide-react";
import { ConfirmEmail } from "@/components/ConfirmEmail";
import { ReceiptToGroup } from "@/components/ReceiptToGroup";
import { SignInButton } from "@/components/SignIn";
import { RachaToggle } from "@/components/ui/RachaToggle";
import { useFinance } from "@/context/FinanceContext";
import { categoryForReceipt, isValidDateISO, receiptProblems } from "@/lib/finance/receipt";
import { readCameraPlan, rememberCamera } from "@/lib/camera";
import { imageToJpegDataUrl, videoFrameToBlob } from "@/lib/image";
import { formatBRL, formatDateBR, getTodayISO, parseBRLInputToCents } from "@/lib/utils";
import type { FieldBox, ReceiptOCRResult, TransactionType } from "@/types/finance";

type Stage = "idle" | "camera" | "reading" | "result";

export function ReceiptCameraScanner({ initialGroupId }: { initialGroupId?: string }) {
  const { user, identityConfirmed, firebaseConfigured, categories, addVariableTransaction, deleteTransaction, notify } = useFinance();
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const readSeq = useRef(0);
  const cameraSeq = useRef(0);

  const [stage, setStage] = useState<Stage>("idle");
  const [usesDeviceCamera, setUsesDeviceCamera] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [problems, setProblems] = useState<string[]>([]);
  const [editing, setEditing] = useState(false);
  const [result, setResult] = useState<ReceiptOCRResult | null>(null);
  const [title, setTitle] = useState("");
  const [amountText, setAmountText] = useState("");
  const [dateISO, setDateISO] = useState("");
  const [isSplit, setIsSplit] = useState(initialGroupId !== undefined);

  const stopCamera = () => {
    cameraSeq.current++;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  };

  useEffect(() => stopCamera, []);

  useEffect(() => {
    if (stage !== "camera" || !videoRef.current) return;
    videoRef.current.srcObject = streamRef.current;
    videoRef.current.play().catch(() => {});
  }, [stage]);

  const reset = () => {
    readSeq.current++;
    stopCamera();
    setStage("idle");
    setPreview(null);
    setError(null);
    setResult(null);
  };

  const startCamera = async () => {
    const seq = ++cameraSeq.current;
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1440 } },
        audio: false,
      });
      // Saiu da tela ou escolheu uma foto enquanto a câmera abria: sem isto, ela ficaria ligada.
      if (seq !== cameraSeq.current) return stream.getTracks().forEach((track) => track.stop());
      streamRef.current = stream;
      rememberCamera();
      setStage("camera");
    } catch {
      if (seq !== cameraSeq.current) return;
      setError("Não consegui abrir a câmera. Libere o acesso no navegador ou envie uma foto da galeria.");
    }
  };

  const canRead = user !== null && identityConfirmed;
  useEffect(() => {
    if (!canRead) return;
    let cancelled = false;
    void readCameraPlan().then((plan) => {
      if (cancelled) return;
      setUsesDeviceCamera(plan === "device");
      if (plan === "open") void startCamera();
    });
    return () => {
      cancelled = true;
    };
  }, [canRead]);

  const openResult = (reading: ReceiptOCRResult) => {
    const found = receiptProblems(reading, getTodayISO());
    setResult(reading);
    setTitle(reading.merchant);
    setAmountText(reading.amountCents > 0 ? (reading.amountCents / 100).toFixed(2).replace(".", ",") : "");
    setDateISO(reading.dateISO);
    setProblems(found);
    setEditing(found.length > 0);
    setStage("result");
  };

  const read = async (image: Blob) => {
    const seq = ++readSeq.current;
    stopCamera();
    setError(null);
    setStage("reading");
    try {
      const dataUrl = await imageToJpegDataUrl(image).catch(() => {
        throw new Error("Não consegui abrir essa imagem. Envie uma foto em JPG ou PNG.");
      });
      if (seq !== readSeq.current) return;
      setPreview(dataUrl);
      const res = await fetch("/api/ocr/receipt", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${await user?.getIdToken()}` },
        body: JSON.stringify({ imageBase64: dataUrl.split(",")[1], mimeType: "image/jpeg" }),
      });
      const data = await res.json().catch(() => null);
      if (seq !== readSeq.current) return;
      if (!res.ok || !data) throw new Error(data?.error ?? "Não foi possível ler a nota agora.");
      openResult(data as ReceiptOCRResult);
    } catch (err) {
      if (seq !== readSeq.current) return;
      setError(err instanceof TypeError ? "Sem conexão pra ler a nota." : (err as Error).message);
      setStage("idle");
    }
  };

  const capture = async () => {
    if (videoRef.current?.videoWidth) await read(await videoFrameToBlob(videoRef.current));
  };

  const fillByHand = () =>
    openResult({
      merchant: "", amountBRL: 0, amountCents: 0, dateISO: getTodayISO(),
      suggestedCategory: "", suggestedType: "expense", confidence: 1,
    });

  const amountCents = parseBRLInputToCents(amountText);
  const canSave = title.trim() !== "" && amountCents > 0 && isValidDateISO(dateISO);

  const save = (type: TransactionType) => {
    if (!canSave || !result) return;
    const tx = addVariableTransaction({
      type,
      nature: "variable",
      title: title.trim(),
      amountCents,
      dateISO,
      status: "paid",
      categoryId: categoryForReceipt(categories, type, result.suggestedCategory),
      notes: result.notes || undefined,
    });
    reset();
    notify({
      tone: "success",
      text: `${type === "income" ? "Entrada" : "Saída"} de ${formatBRL(amountCents)} lançada.`,
      action: { label: "Desfazer", run: () => deleteTransaction(tx.id) },
    });
  };

  return (
    <div className="mx-auto max-w-xl space-y-4">
      {!user && stage !== "result" && (
        <section className="card py-10 text-center">
          <ScanLine className="mx-auto h-8 w-8 text-brand" aria-hidden="true" />
          <h2 className="mt-4 card-title">
            {firebaseConfigured ? "Entre pra ler notas" : "Leitor indisponível"}
          </h2>
          <p className="mx-auto mt-1 max-w-[40ch] text-pretty text-muted">
            {firebaseConfigured
              ? "A leitura automática faz parte da sua conta. Sem entrar, você ainda pode lançar à mão."
              : "O login ainda não foi configurado neste ambiente, e o leitor depende dele. Você pode lançar à mão."}
          </p>
          <div className="mx-auto mt-6 flex max-w-xs flex-col gap-2">
            {firebaseConfigured && <SignInButton />}
            <button onClick={fillByHand} className="btn text-brand hover:bg-brand-tint">
              Preencher à mão
            </button>
          </div>
        </section>
      )}

      {user && !identityConfirmed && stage !== "result" && <ConfirmEmail onFillByHand={fillByHand} />}

      {canRead && stage !== "result" && (
        <>
          <div className="relative flex aspect-[3/4] max-h-[60dvh] w-full items-center justify-center overflow-hidden rounded-2xl bg-ink text-white sm:aspect-[4/3]">
            {stage === "camera" && (
              <video ref={videoRef} playsInline muted className="h-full w-full object-cover" aria-label="Imagem da câmera" />
            )}
            {stage === "reading" && preview && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={preview} alt="Nota enviada" className="h-full w-full object-contain opacity-40" />
            )}
            {stage === "reading" ? (
              <p role="status" className="absolute animate-pulse text-lg font-semibold">
                Lendo valor e data…
              </p>
            ) : (
              <>
                <ViewfinderCorners />
                {stage === "idle" && (
                  <p className="max-w-[26ch] text-balance text-center text-white/80">
                    Deixe o valor total e a data dentro do quadro, com boa luz.
                  </p>
                )}
              </>
            )}
          </div>

          {error && (
            <div role="alert" className="rounded-xl bg-outflow-tint px-4 py-3 text-sm">
              <p className="font-medium text-outflow">{error}</p>
              <button onClick={fillByHand} className="min-h-11 font-semibold underline underline-offset-4">
                Preencher à mão
              </button>
            </div>
          )}

          {stage === "reading" ? (
            <button onClick={reset} className="btn-quiet w-full">
              Cancelar
            </button>
          ) : (
            <div className="flex gap-2">
              {stage === "camera" ? (
                <button onClick={capture} className="btn-primary flex-1">
                  <Camera className="h-5 w-5" /> Fotografar
                </button>
              ) : usesDeviceCamera ? (
                <PhotoInput className="btn-primary" fromCamera onPhoto={read}>
                  <Camera className="h-5 w-5" /> Abrir câmera
                </PhotoInput>
              ) : (
                <button onClick={startCamera} className="btn-primary flex-1">
                  <Camera className="h-5 w-5" /> Abrir câmera
                </button>
              )}
              <PhotoInput className="btn-quiet" onPhoto={read}>
                <ImageUp className="h-5 w-5" /> Enviar foto
              </PhotoInput>
            </div>
          )}
        </>
      )}

      {stage === "result" && (
        <>
        {preview && result && (
          <div className="flex justify-center rounded-2xl bg-ink p-3">
            <div className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={preview} alt="Nota lida" className="max-h-[50dvh] rounded-lg" />
              <FieldFrame box={result.dateBox} label="Data" />
              <FieldFrame box={result.amountBox} label="Total" />
            </div>
          </div>
        )}
        <div className="receipt-shadow">
        <section aria-labelledby="receipt-title" className="receipt space-y-5 bg-paper px-5 pb-10 pt-6 sm:px-8">
          <div>
            <h2 id="receipt-title" className="display truncate text-2xl">
              {title || "Nova nota"}
            </h2>
            <p className="display mt-3 text-6xl">{formatBRL(amountCents)}</p>
            <p className="mt-2 font-medium">{isValidDateISO(dateISO) ? formatDateBR(dateISO) : "Sem data"}</p>
          </div>

          {problems.length > 0 && (
            <p role="status" className="rounded-xl bg-pending-tint px-4 py-3 text-sm font-medium text-pending">
              Não li bem {problems.join(" e ")}. Confira antes de lançar.
            </p>
          )}

          {editing ? (
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <label htmlFor="receipt-name" className="label">
                  Descrição
                </label>
                <input id="receipt-name" maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} className="field" />
              </div>
              <div className="min-w-0">
                <label htmlFor="receipt-amount" className="label">
                  Valor (R$)
                </label>
                <input
                  id="receipt-amount"
                  inputMode="decimal"
                  placeholder="0,00"
                  value={amountText}
                  onChange={(e) => setAmountText(e.target.value)}
                  className="field"
                />
              </div>
              <div className="min-w-0">
                <label htmlFor="receipt-date" className="label">
                  Data
                </label>
                <input
                  id="receipt-date"
                  type="date"
                  value={dateISO}
                  onChange={(e) => setDateISO(e.target.value)}
                  className="field"
                />
              </div>
            </div>
          ) : (
            <button onClick={() => setEditing(true)} className="btn border-2 border-ink hover:bg-white">
              <Pencil className="h-4 w-4" /> Corrigir
            </button>
          )}

          <div>
            <p className="mb-2 font-semibold">Quem paga esta nota?</p>
            <RachaToggle label="Quem paga esta nota?" isSplit={isSplit} onChange={setIsSplit} />
          </div>

          {isSplit ? (
            <ReceiptToGroup
              title={title}
              amountCents={amountCents}
              dateISO={dateISO}
              canSave={canSave}
              suggestedCategory={result?.suggestedCategory ?? ""}
              notes={result?.notes || undefined}
              initialGroupId={initialGroupId}
              onSaved={reset}
            />
          ) : (
            <div>
              <p className="mb-2 font-semibold">Foi uma entrada ou uma saída?</p>
              <div className="grid grid-cols-2 gap-3">
                <button
                  onClick={() => save("expense")}
                  disabled={!canSave}
                  className="btn min-h-16 bg-outflow text-base text-white hover:bg-outflow/90"
                >
                  <ArrowUpRight className="h-5 w-5" /> Saída
                </button>
                <button
                  onClick={() => save("income")}
                  disabled={!canSave}
                  className="btn min-h-16 bg-inflow text-base text-white hover:bg-inflow/90"
                >
                  <ArrowDownLeft className="h-5 w-5" /> Entrada
                </button>
              </div>
            </div>
          )}

          <button onClick={reset} className="btn w-full hover:bg-white">
            <RotateCcw className="h-4 w-4" /> Descartar e ler outra
          </button>
        </section>
        </div>
        </>
      )}
    </div>
  );
}

/** Moldura no lugar da foto de onde o dado saiu, para a pessoa conferir com os olhos. */
function FieldFrame({ box, label }: { box?: FieldBox; label: string }) {
  if (!box) return null;
  return (
    <span
      className="absolute -m-1 box-content rounded-md border-[3px] border-brand p-1"
      style={{ top: `${box.top}%`, left: `${box.left}%`, width: `${box.width}%`, height: `${box.height}%` }}
    >
      <span className="absolute bottom-full left-0 -ml-[3px] rounded-t-md bg-brand px-2 text-xs font-bold text-white">{label}</span>
    </span>
  );
}

function ViewfinderCorners() {
  const corners = [
    "left-6 top-6 rounded-tl-xl border-l-2 border-t-2",
    "right-6 top-6 rounded-tr-xl border-r-2 border-t-2",
    "bottom-6 left-6 rounded-bl-xl border-b-2 border-l-2",
    "bottom-6 right-6 rounded-br-xl border-b-2 border-r-2",
  ];
  return corners.map((position) => (
    <span key={position} aria-hidden="true" className={`pointer-events-none absolute h-10 w-10 border-white/70 ${position}`} />
  ));
}

function PhotoInput({
  className,
  fromCamera = false,
  onPhoto,
  children,
}: {
  className: string;
  /** Abre a câmera do aparelho no lugar da galeria. */
  fromCamera?: boolean;
  onPhoto: (photo: File) => void;
  children: React.ReactNode;
}) {
  return (
    <label className={`${className} flex-1 cursor-pointer focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-brand`}>
      {children}
      <input
        type="file"
        accept="image/*"
        capture={fromCamera ? "environment" : undefined}
        className="sr-only"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) onPhoto(file);
        }}
      />
    </label>
  );
}
