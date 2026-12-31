import React from "react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { HeroReceipt } from "@/components/landing/HeroReceipt";
import { APP_NAME, APP_SLOGAN, SITE_URL } from "@/lib/brand";
import { buildChargeMessage } from "@/lib/finance/splitwise";
import {
  BALANCE_CENTS,
  EXPENSE_CENTS,
  GROUP,
  LIMITS,
  MONTH,
  RECEIPT,
  SETTLEMENT,
} from "@/lib/landingExample";
import { cn, formatBRL } from "@/lib/utils";

export const metadata: Metadata = {
  title: { absolute: `${APP_NAME}: despesas pessoais e gastos em grupo` },
};

const SECTIONS = [
  { id: "gastos", label: "Gastos pessoais" },
  { id: "grupos", label: "Gastos em grupo" },
  { id: "notas", label: "Leitura de nota" },
  { id: "limites", label: "Limites" },
];

const WRAP = "mx-auto max-w-7xl px-5 sm:px-8";
const TITLE = "display text-[clamp(2.75rem,7vw,5.5rem)]";
const LEAD = "mt-5 max-w-[46ch] text-pretty text-lg";

export default function LandingPage() {
  return (
    <div className="overflow-x-clip bg-white">
      <Hero />
      <main>
        <PersonalSpending />
        <Groups />
        <ReceiptReading />
        <Limits />
      </main>
      <Closing />
    </div>
  );
}

function Hero() {
  return (
    <header className="bg-brand text-white">
      <div className={cn(WRAP, "flex items-center justify-between gap-4 py-4")}>
        <span className="flex items-center gap-2.5 text-lg font-bold tracking-tight">
          <Image src="/icon.svg" alt="" width={36} height={36} unoptimized />
          {APP_NAME}
        </span>
        <nav aria-label="Funções" className="hidden gap-6 text-sm font-semibold lg:flex">
          {SECTIONS.map(({ id, label }) => (
            <a key={id} href={`#${id}`} className="on-color py-3 underline-offset-4 hover:underline">
              {label}
            </a>
          ))}
        </nav>
        <Link href="/entrar" className="on-color btn border-2 border-white text-white hover:bg-brand-strong">
          Entrar
        </Link>
      </div>

      <div className={cn(WRAP, "grid items-start gap-12 pt-8 lg:grid-cols-[1.35fr_1fr] lg:gap-8 lg:pt-14")}>
        <div className="lg:pb-24">
          <h1 className="display text-[16vw] sm:text-[clamp(4.25rem,12.5vw,10.5rem)]">
            <SloganLines />
          </h1>
          <p className="mt-7 max-w-[44ch] text-pretty text-lg sm:text-xl">
            Controle suas despesas pessoais e os gastos do grupo no mesmo lugar. Quando a conta é de todo mundo, o app faz
            o racha.
          </p>
          <Actions className="mt-8" />
        </div>
        <div className="relative z-10 -mb-24 lg:-mb-32">
          <HeroReceipt />
        </div>
      </div>
    </header>
  );
}

function SloganLines() {
  const [first, second] = APP_SLOGAN.split(" / ");
  return (
    <>
      <span className="block">{first}&nbsp;/</span>{" "}
      <span className="mt-[0.12em] block">{second}</span>
    </>
  );
}

function Actions({ className }: { className?: string }) {
  return (
    <div className={cn("flex flex-col gap-3 sm:flex-row", className)}>
      <Link href="/entrar" className="on-color btn min-h-14 bg-paper px-7 text-lg font-bold text-ink hover:bg-white">
        Começar agora
      </Link>
      <Link
        href="/inicio"
        className="on-color btn min-h-14 whitespace-nowrap border-2 border-white px-3 text-lg text-white min-[360px]:px-7 hover:bg-brand-strong"
      >
        Ver com dados de exemplo
      </Link>
    </div>
  );
}

function ReceiptReading() {
  return (
    <section id="notas" className="bg-surface">
      <div className={cn(WRAP, "grid items-center grid-cols-1 gap-8 py-16 lg:grid-cols-2 lg:py-28")}>
      <div>
        <h2 className={TITLE}>Fotografou, lançou.</h2>
        <p className={LEAD}>
          Aponte a câmera pra nota. O app lê o valor e a data. Se a foto não deixa ler, ele pergunta em vez de chutar.
        </p>
      </div>

      <figure
        role="img"
        aria-label={`Exemplo: a câmera lê ${formatBRL(RECEIPT.totalCents)} e a data ${RECEIPT.date} na nota do ${RECEIPT.merchant}`}
        className="grid overflow-hidden rounded-2xl bg-ink sm:grid-cols-2"
      >
        <div className="relative overflow-hidden px-8 pt-10">
          <div className="-rotate-3 bg-paper px-5 py-6 text-sm">
            <p className="display text-xl">{RECEIPT.merchant}</p>
            <Reading>{RECEIPT.date}</Reading>
            <ul className="my-3 space-y-1 border-y-2 border-dashed border-ink/40 py-3">
              {RECEIPT.items.map((item) => (
                <li key={item.label} className="flex justify-between gap-2">
                  <span className="truncate">{item.label}</span>
                  <span className="shrink-0">{formatBRL(item.cents)}</span>
                </li>
              ))}
            </ul>
            <Reading>Total {formatBRL(RECEIPT.totalCents)}</Reading>
            <div className="h-10" />
          </div>
        </div>
        <div className="flex flex-col justify-center gap-5 p-8 text-white">
          <div>
            <p className="text-sm text-white/80">Valor</p>
            <p className="display text-5xl">{formatBRL(RECEIPT.totalCents)}</p>
          </div>
          <div>
            <p className="text-sm text-white/80">Data</p>
            <p className="display text-3xl">{RECEIPT.date}</p>
          </div>
          <div className="grid grid-cols-2 gap-2 text-center text-sm font-bold text-ink">
            <span className="rounded-xl bg-white py-3">Entrada</span>
            <span className="rounded-xl bg-paper py-3">Saída</span>
          </div>
        </div>
      </figure>
      </div>
    </section>
  );
}

function Reading({ children }: { children: React.ReactNode }) {
  return (
    <p className="-mx-1.5 mt-1 w-fit rounded-md px-1.5 py-1 text-base font-bold outline outline-[3px] outline-brand">
      {children}
    </p>
  );
}

function PersonalSpending() {
  const rows = [
    { label: "Entrou", cents: MONTH.incomeCents, className: "text-inflow" },
    { label: "Saiu", cents: EXPENSE_CENTS, className: "text-outflow" },
    { label: "Sobrou", cents: BALANCE_CENTS, className: "border-t-4 border-ink pt-4" },
  ];
  return (
    <section id="gastos" className="bg-surface">
      <div className={cn(WRAP, "pb-16 pt-36 lg:pb-28 lg:pt-48")}>
        <dl className="space-y-2">
          {rows.map((row) => (
            <div key={row.label} className={cn("flex flex-wrap items-baseline justify-between gap-x-6", row.className)}>
              <dt className="display text-[clamp(2rem,6vw,5rem)]">{row.label}</dt>
              <dd className="display text-[clamp(3.25rem,12vw,10rem)]">{formatBRL(row.cents)}</dd>
            </div>
          ))}
        </dl>

        <div className="mt-12 grid gap-x-12 lg:grid-cols-2 lg:items-end">
          <h2 className={TITLE}>Seu mês em três linhas.</h2>
          <p className={LEAD}>Conta fixa você lança uma vez, e ela volta todo mês. Compra no cartão cai na fatura certa.</p>
        </div>
      </div>
    </section>
  );
}

function Limits() {
  return (
    <section id="limites" className="bg-paper">
      <div className={cn(WRAP, "py-16 lg:py-28")}>
        <div className="grid gap-x-12 lg:grid-cols-2 lg:items-end">
          <h2 className={TITLE}>Põe limite nesse delivery.</h2>
          <p className={LEAD}>
            Escolha quanto cada categoria pode gastar no mês e veja quanto ainda cabe.
          </p>
        </div>
        <ul className="mt-10 space-y-7">
          {LIMITS.slice(1).map(({ label, spentCents, limitCents }) => {
            const left = limitCents - spentCents;
            return (
              <li key={label}>
                <div className="flex flex-wrap items-baseline justify-between gap-x-6">
                  <span className="display text-4xl sm:text-5xl">{label}</span>
                  <span className="text-lg font-bold sm:text-2xl">
                    {left < 0 ? `Passou ${formatBRL(-left)}` : `Cabe ${formatBRL(left)}`}
                  </span>
                </div>
                <div className="mt-3 h-10 overflow-hidden rounded-lg bg-white" aria-hidden="true">
                  <div
                    className={cn("h-full", left < 0 ? "bg-outflow" : "bg-ink")}
                    style={{ width: `${Math.min(100, (spentCents / limitCents) * 100)}%` }}
                  />
                </div>
                <p className="mt-2">
                  {formatBRL(spentCents)} de {formatBRL(limitCents)}
                </p>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

function Groups() {
  const nameOf = new Map(GROUP.members.map((m) => [m.id, m.name]));
  return (
    <section id="grupos" className={cn(WRAP, "grid grid-cols-1 gap-10 py-16 lg:grid-cols-[1.2fr_1fr] lg:py-28")}>
      <div>
        <h2 className={TITLE}>Rache a conta, não a amizade.</h2>
        <p className={LEAD}>
          Anote quem pagou o quê. O app faz a divisão e mostra quem deve pra quem, com o menor número de Pix possível.
        </p>
        <ul className="mt-8 divide-y divide-line border-y border-line text-lg">
          {SETTLEMENT.transfers.map((transfer) => (
            <li key={transfer.fromMemberId} className="flex items-baseline justify-between gap-4 py-4">
              <span>
                <strong>{nameOf.get(transfer.fromMemberId)}</strong> paga pra você
              </span>
              <span className="display text-3xl text-inflow">{formatBRL(transfer.amountCents)}</span>
            </li>
          ))}
        </ul>
      </div>
      <div className="self-end">
        <p className="mb-5 max-w-[40ch] text-pretty text-lg">
          Tem gente no grupo que não usa o app? A cobrança vai pronta pelo WhatsApp, com o Pix copia e cola já no valor.
        </p>
        <div className="rounded-2xl bg-inflow-tint p-5 sm:p-8">
          <p className="ml-auto max-w-sm whitespace-pre-line break-words rounded-2xl rounded-tr-sm bg-white p-4 text-[0.95rem] leading-relaxed">
            <WhatsAppText text={buildChargeMessage(GROUP, SETTLEMENT.transfers[0], SITE_URL)} />
          </p>
        </div>
      </div>
    </section>
  );
}

/** Mostra *negrito* e _itálico_ como o WhatsApp mostra. */
function WhatsAppText({ text }: { text: string }) {
  return text.split(/(\*[^*]+\*|_[^_]+_)/).map((part, i) => {
    if (part.startsWith("*")) return <strong key={i}>{part.slice(1, -1)}</strong>;
    if (part.startsWith("_")) return <em key={i}>{part.slice(1, -1)}</em>;
    return part;
  });
}

function Closing() {
  return (
    <footer className="bg-brand text-white">
      <div className={cn(WRAP, "py-16 lg:py-28")}>
        <h2 className="display text-[16vw] sm:text-[clamp(3.5rem,11vw,9rem)]">
          <SloganLines />
        </h2>
        <p className={LEAD}>
          Entre com o Google ou com seu e-mail e leve seus lançamentos pra todos os seus aparelhos. Sem conta, eles
          ficam só neste aqui.
        </p>
        <Actions className="mt-8" />
      </div>
      <div className={cn(WRAP, "flex flex-wrap justify-between gap-x-8 gap-y-1 border-t border-white/30 py-5 text-sm")}>
        <p className="py-3">{APP_NAME}. Os valores desta página são exemplos.</p>
        <Link href="/exclusao-de-dados" className="on-color py-3 underline underline-offset-4">
          Como excluir seus dados
        </Link>
      </div>
    </footer>
  );
}
