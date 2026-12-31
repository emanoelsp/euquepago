"use client";

import { useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ReceiptPaper } from "@/components/ReceiptPaper";
import { SignInOptions } from "@/components/SignIn";
import { useFinance } from "@/context/FinanceContext";
import { APP_NAME } from "@/lib/brand";
import { GROUP, SETTLEMENT } from "@/lib/landingExample";
import { formatBRL } from "@/lib/utils";

export default function EntrarPage() {
  const { user, firebaseConfigured } = useFinance();
  const router = useRouter();

  useEffect(() => {
    if (user) router.replace("/inicio");
  }, [user, router]);

  return (
    <div className="grid min-h-dvh grid-rows-[auto_1fr] bg-white lg:grid-cols-[1.1fr_1fr] lg:grid-rows-1">
      <header className="relative h-52 overflow-hidden bg-brand text-white lg:h-auto lg:min-h-[46rem]">
        <Link
          href="/"
          className="on-color absolute left-5 top-4 z-10 flex min-h-11 items-center gap-2.5 text-lg font-bold tracking-tight lg:left-8 lg:top-6"
        >
          <Image src="/icon.svg" alt="" width={36} height={36} unoptimized />
          {APP_NAME}
        </Link>
        <div
          aria-hidden="true"
          className="flex justify-center px-8 pt-20 lg:sticky lg:top-0 lg:h-dvh lg:min-h-[46rem] lg:items-center lg:pt-12"
        >
          <ReceiptPaper className="-rotate-3 lg:max-w-[27rem] 2xl:scale-125">
            <p className="display mt-6 text-6xl min-[360px]:text-7xl">{formatBRL(SETTLEMENT.transfers[0].amountCents)}</p>
            <p className="mt-1 font-medium">pra cada um, no racha de {GROUP.members.length}</p>
          </ReceiptPaper>
        </div>
      </header>

      <main className="flex flex-col justify-center px-5 py-8 sm:px-8 lg:py-12">
        <div className="mx-auto w-full max-w-md">
          <h1 className="page-title">Entre na sua conta</h1>
          <p className="mb-7 mt-2 text-pretty text-muted">
            {firebaseConfigured
              ? "Seus lançamentos ficam na nuvem e aparecem em todos os seus aparelhos."
              : "O login ainda não foi configurado neste ambiente. Você pode usar o app só neste aparelho."}
          </p>
          {firebaseConfigured && <SignInOptions />}
          <Link href="/inicio" className="btn-quiet mt-4 w-full">
            Usar sem conta, só neste aparelho
          </Link>
        </div>
      </main>
    </div>
  );
}
