"use client";

import React, { Fragment, useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  CircleUser,
  Cloud,
  HardDrive,
  Home,
  LogOut,
  Plus,
  RefreshCw,
  Settings,
  Users,
  Wallet,
  X,
  type LucideIcon,
} from "lucide-react";
import { NameDialog } from "@/components/NameDialog";
import { NoticesButton } from "@/components/NoticesButton";
import { SignInButton } from "@/components/SignIn";
import { useFinance } from "@/context/FinanceContext";
import { QuickEntryProvider, useQuickEntry } from "@/context/QuickEntryContext";
import { APP_NAME, APP_SLOGAN } from "@/lib/brand";
import { identityProof } from "@/lib/firebase/signIn";
import { cn } from "@/lib/utils";

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Telas dentro da seção; o nome da seção abre a primeira. */
  children?: { href: string; label: string }[];
}

const NAV_ITEMS: NavItem[] = [
  { href: "/inicio", label: "Início", icon: Home },
  {
    href: "/eu-que-pago",
    label: "Eu que pago",
    icon: Wallet,
    children: [{ href: "/lancamentos", label: "Lançamentos" }],
  },
  { href: "/e-pra-rachar", label: "É pra Rachar", icon: Users },
  { href: "/relatorios", label: "Relatórios", icon: BarChart3 },
];
const ACCOUNT_ITEMS: NavItem[] = [
  { href: "/perfil", label: "Perfil", icon: CircleUser },
  { href: "/configuracoes", label: "Ajustes", icon: Settings },
];

const isInSection = (item: NavItem, pathname: string) =>
  item.href === pathname || Boolean(item.children?.some((child) => child.href === pathname));

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [skippedName, setSkippedName] = useState(false);
  const { user, userName, status, storageMode, firebaseConfigured, retryLoad, logout } = useFinance();
  // Abre sem login e sem esperar os dados: é o endereço informado à Meta.
  const isPublicPage = pathname === "/exclusao-de-dados";
  const section = NAV_ITEMS.find((item) => isInSection(item, pathname));
  const StorageIcon = storageMode === "firebase" ? Cloud : HardDrive;
  const storageLabel = storageMode === "firebase" ? "Salvo na nuvem" : "Salvo só neste aparelho";

  // Login e convite ocupam a tela inteira, sem menu.
  if (pathname === "/entrar" || pathname === "/convite") {
    return (
      <>
        {children}
        <NoticeBar />
      </>
    );
  }
  const needsName = user !== null && !userName && !skippedName && identityProof(user) === "phone";
  const canLaunch = status === "ready";

  return (
    <QuickEntryProvider>
    <div className="flex min-h-dvh flex-col md:flex-row">
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col bg-brand p-4 text-white md:flex">
        <Brand />
        <p className="mt-2 px-1 text-sm text-white/90">{APP_SLOGAN}</p>
        <LaunchButton disabled={!canLaunch} className="on-color btn mt-5 min-h-12 bg-white text-base text-ink hover:bg-paper">
          <Plus className="h-5 w-5" /> Lançar
        </LaunchButton>
        <nav aria-label="Principal" className="-mx-1 mt-3 min-h-0 flex-1 space-y-1 overflow-y-auto px-1 py-1">
          {NAV_ITEMS.map((item) => (
            <div key={item.href}>
              <SideLink {...item} isCurrent={pathname === item.href} />
              {item.children?.map((child) => (
                <SideLink key={child.href} {...child} isCurrent={pathname === child.href} />
              ))}
            </div>
          ))}
        </nav>
        <div className="space-y-1 border-t border-white/30 pt-3">
          <NoticesButton className="on-color flex min-h-11 w-full items-center gap-3 rounded-xl px-3 font-semibold text-white transition-colors duration-100 hover:bg-brand-strong">
            Avisos
          </NoticesButton>
          {ACCOUNT_ITEMS.map((item) => (
            <SideLink key={item.href} {...item} isCurrent={pathname === item.href} />
          ))}
          <p className="flex items-center gap-3 px-3 py-2 text-sm text-white/90">
            <StorageIcon className="h-4 w-4 shrink-0" />
            <span className="truncate">{user ? (userName ?? user.email ?? user.phoneNumber) : storageLabel}</span>
          </p>
          {user ? (
            <button onClick={logout} className="on-color btn-quiet w-full">
              <LogOut className="h-4 w-4" /> Sair
            </button>
          ) : (
            firebaseConfigured && <SignInButton className="on-color w-full bg-paper text-ink hover:bg-white" />
          )}
        </div>
      </aside>

      <header className="sticky top-0 z-30 flex items-center justify-between bg-brand py-1.5 text-white pl-4 pr-2 md:hidden">
        <Brand />
        <div className="flex items-center gap-1">
          <StorageIcon className="h-4 w-4 text-white/90 max-[359px]:hidden" role="img" aria-label={storageLabel} />
          <NoticesButton className="on-color btn-icon text-white hover:bg-brand-strong hover:text-white" />
          {ACCOUNT_ITEMS.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              aria-label={label}
              className="on-color btn-icon text-white hover:bg-brand-strong hover:text-white"
            >
              <Icon className="h-5 w-5" />
            </Link>
          ))}
        </div>
      </header>

      <main className="min-w-0 flex-1 pb-28 md:pb-10">
        {section?.children && (
          <nav aria-label={section.label} className="flex gap-1 overflow-x-auto border-b border-line bg-white px-3 md:hidden">
            {[{ href: section.href, label: "O mês" }, ...section.children].map(({ href, label }) => (
              <Link
                key={href}
                href={href}
                aria-current={pathname === href ? "page" : undefined}
                className={cn(
                  "my-1 flex min-h-11 items-center whitespace-nowrap rounded-xl px-3 text-sm font-semibold",
                  pathname === href ? "bg-paper text-ink" : "text-muted"
                )}
              >
                {label}
              </Link>
            ))}
          </nav>
        )}
        <div className="mx-auto max-w-6xl p-4 md:p-8">
          {!isPublicPage && status === "loading" && <LoadingState />}
          {!isPublicPage && status === "error" && <ErrorState onRetry={retryLoad} />}
          {(isPublicPage || status === "ready") && children}
        </div>
      </main>

      <NoticeBar />
      {status === "ready" && needsName && <NameDialog onClose={() => setSkippedName(true)} />}

      <nav
        aria-label="Principal"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        {NAV_ITEMS.map(({ href, label, icon: Icon }, i) => (
          <Fragment key={href}>
          {i === NAV_ITEMS.length / 2 && (
            <LaunchButton
              disabled={!canLaunch}
              className="-mt-4 flex h-16 w-16 flex-col items-center justify-center justify-self-center rounded-full border-4 border-white bg-paper text-ink active:bg-ink active:text-white"
            >
              <Plus className="h-7 w-7" strokeWidth={2.5} aria-hidden="true" />
              <span className="sr-only">Lançar</span>
            </LaunchButton>
          )}
          <Link
            href={href}
            aria-current={pathname === href ? "page" : section?.href === href ? "true" : undefined}
            className={cn(
              "flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-medium",
              section?.href === href ? "font-bold text-ink" : "text-muted"
            )}
          >
            <span className={cn("rounded-full px-4 py-0.5", section?.href === href && "bg-paper")}>
              <Icon className="h-5 w-5" />
            </span>
            {label}
          </Link>
          </Fragment>
        ))}
      </nav>
    </div>
    </QuickEntryProvider>
  );
}

function LaunchButton({ disabled, className, children }: { disabled: boolean; className: string; children: React.ReactNode }) {
  const openEntry = useQuickEntry();
  return (
    <button type="button" disabled={disabled} onClick={() => openEntry()} className={className}>
      {children}
    </button>
  );
}

function SideLink({ href, label, icon: Icon, isCurrent }: { href: string; label: string; icon?: LucideIcon; isCurrent: boolean }) {
  return (
    <Link
      href={href}
      aria-current={isCurrent ? "page" : undefined}
      className={cn(
        "on-color flex items-center gap-3 rounded-xl px-3 transition-colors duration-100",
        Icon ? "min-h-11 font-semibold" : "min-h-10 pl-11 text-sm font-medium",
        isCurrent ? "bg-paper text-ink" : "text-white hover:bg-brand-strong"
      )}
    >
      {Icon && <Icon className="h-5 w-5 shrink-0" />}
      {label}
    </Link>
  );
}

function Brand() {
  return (
    <Link href="/inicio" className="on-color flex items-center gap-2.5 text-lg font-bold tracking-tight">
      <Image src="/icon.svg" alt="" width={36} height={36} unoptimized />
      {APP_NAME}
    </Link>
  );
}

function LoadingState() {
  return (
    <div role="status" aria-label="Carregando seus dados" className="space-y-6">
      <div className="skeleton h-10 w-56" />
      <div className="skeleton h-56" />
      <div className="grid gap-6 lg:grid-cols-5">
        <div className="skeleton h-80 lg:col-span-3" />
        <div className="skeleton h-80 lg:col-span-2" />
      </div>
    </div>
  );
}

function ErrorState({ onRetry }: { onRetry: () => void }) {
  return (
    <div role="alert" className="mx-auto max-w-md py-24 text-center">
      <h1 className="text-xl font-bold">Não foi possível carregar seus dados</h1>
      <p className="mt-2 text-muted">
        Nada foi perdido: seus lançamentos continuam na nuvem. Confira a internet e tente de novo.
      </p>
      <button onClick={onRetry} className="btn-primary mt-6">
        <RefreshCw className="h-4 w-4" /> Tentar de novo
      </button>
    </div>
  );
}

function NoticeBar() {
  const { notice, dismissNotice } = useFinance();
  const noticeId = notice?.id;

  useEffect(() => {
    if (!noticeId) return;
    const timer = setTimeout(dismissNotice, 7000);
    return () => clearTimeout(timer);
    // dismissNotice muda a cada renderização; o prazo só recomeça com um aviso novo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [noticeId]);

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-4 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-40 flex justify-center md:bottom-6"
    >
      {notice && (
        <div
          key={notice.id}
          className={cn(
            "notice pointer-events-auto flex max-w-md items-center gap-2 rounded-xl py-1 pl-4 pr-1 text-sm font-medium text-white shadow-lg",
            notice.tone === "error" ? "bg-outflow" : "bg-ink"
          )}
        >
          <span className="py-2">{notice.text}</span>
          {notice.action && (
            <button
              onClick={() => {
                dismissNotice();
                notice.action?.run();
              }}
              className="min-h-11 rounded-lg px-3 font-bold underline underline-offset-4"
            >
              {notice.action.label}
            </button>
          )}
          <button
            onClick={dismissNotice}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg"
            aria-label="Fechar aviso"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}
