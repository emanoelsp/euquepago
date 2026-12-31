"use client";

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { deleteUser, onAuthStateChanged, updateProfile, type User } from "firebase/auth";
import type { Firestore } from "firebase/firestore";
import {
  allWritesSent,
  clearPendingCache,
  getFirebaseServices,
  isFirebaseConfigured,
  signOutAndClear,
} from "@/lib/firebase/client";
import {
  confirmIdentity,
  hasConfirmedIdentity,
  requestPasswordReset,
  signInWith,
  type SignInRequest,
} from "@/lib/firebase/signIn";
import {
  applyEdit,
  buildFixedSeries,
  extendContinuous,
  type CreateFixedSeriesInput,
  type EditScope,
} from "@/lib/finance/recurrence";
import { buildInitialSeedData, STARTER_CATEGORIES } from "@/lib/storage/seed";
import {
  deleteAccountDataFirestore,
  deleteCardFirestore,
  deleteCategoryFirestore,
  deleteTransactionsFirestore,
  loadFirestoreState,
  loadLocalState,
  restoreBackupFirestore,
  saveLocalState,
  syncGroupTransactionsFirestore,
  upsertBatchTransactionsFirestore,
  upsertCardFirestore,
  upsertCategoryFirestore,
  upsertTransactionFirestore,
  type FinanceStateSnapshot,
} from "@/lib/storage/repository";
import { buildCardPurchase, type CardPurchaseInput } from "@/lib/finance/card";
import { generateId, getTodayISO } from "@/lib/utils";
import type { ImportItem } from "@/lib/finance/statement";
import { syncGroupTransactions } from "@/lib/finance/groupLedger";
import { groupNews } from "@/lib/finance/settlement";
import { joinGroupFirestore, readInviteFirestore, watchGroups, type GroupInvite, type Viewer } from "@/lib/storage/groupStore";
import { accountName, useGroupActions } from "@/context/useGroupActions";
import type { Card, Category, SplitGroup, Transaction, TransactionStatus } from "@/types/finance";

export interface Notice {
  id: string;
  tone: "success" | "error";
  text: string;
  action?: { label: string; run: () => void };
}

type NewTransaction = Omit<Transaction, "id" | "createdAtISO" | "competenceMonth">;

interface FinanceContextValue extends FinanceStateSnapshot, GroupActions {
  status: "loading" | "ready" | "error";
  user: User | null;
  storageMode: "firebase" | "local";
  firebaseConfigured: boolean;
  notice: Notice | null;
  notify: (notice: Omit<Notice, "id">) => void;
  dismissNotice: () => void;
  retryLoad: () => void;
  /** Devolve a mensagem de erro para mostrar, ou `null`. */
  signIn: (request: SignInRequest) => Promise<string | null>;
  resetPassword: (email: string) => Promise<string | null>;
  /** E-mail e celular confirmados, por onde os outros chamam a pessoa. */
  myContacts: string[];
  /** Convites de grupo à espera da resposta da pessoa. */
  invites: SplitGroup[];
  readInvite: (inviteId: string) => Promise<GroupInvite | null>;
  /** Devolve a mensagem de erro para mostrar, ou `null`. */
  joinGroup: (invite: GroupInvite, who: { memberId: string } | { name: string }) => Promise<string | null>;
  /** Nome da conta. Quem entra pelo celular começa sem nenhum. */
  userName: string | null;
  saveUserName: (name: string) => Promise<string | null>;
  /** Depois de ligar um celular à conta: os convites para ele passam a aparecer. */
  reloadAccount: () => Promise<void>;
  /** `false` só para conta de e-mail e senha que ainda não confirmou o e-mail. */
  identityConfirmed: boolean;
  /** Consulta de novo se o e-mail foi confirmado. */
  refreshIdentity: () => Promise<boolean>;
  logout: () => Promise<void>;
  /** Devolve a mensagem de erro para mostrar, ou `null` se deu certo ou a pessoa desistiu. */
  deleteAccount: (password: string) => Promise<string | null>;
  addVariableTransaction: (tx: NewTransaction) => Transaction;
  addFixedTransactionSeries: (input: CreateFixedSeriesInput) => void;
  /** Devolve as parcelas; a primeira é a da próxima fatura. */
  addCardPurchase: (input: CardPurchaseInput) => Transaction[];
  saveCard: (card: Card) => void;
  removeCard: (cardId: string) => void;
  updateTransaction: (tx: Transaction, scope?: EditScope) => void;
  toggleTransactionStatus: (txId: string) => void;
  setTransactionsStatus: (txIds: string[], status: TransactionStatus) => void;
  deleteTransaction: (txId: string, scope?: EditScope) => void;
  /** Lança o que veio do extrato e dá baixa nas contas que ele pagou. */
  importStatement: (items: ImportItem[]) => void;
  saveCategory: (category: Category) => void;
  removeCategory: (categoryId: string) => void;
  importFullBackup: (snapshot: FinanceStateSnapshot) => Promise<void>;
  resetDemoData: () => void;
  startEmpty: () => void;
}

type GroupActions = ReturnType<typeof useGroupActions>;

const viewerOf = (user: User): Viewer => ({
  uid: user.uid,
  contacts: [user.emailVerified && user.email?.toLowerCase(), user.phoneNumber].flatMap((contact) => contact || []),
});

const EMPTY: FinanceStateSnapshot = { categories: [], recurrences: [], transactions: [], groups: [], cards: [] };

const FinanceContext = createContext<FinanceContextValue | null>(null);

function upsertById<T extends { id: string }>(list: T[], items: T[]): T[] {
  const byId = new Map(items.map((item) => [item.id, item]));
  const updated = list.map((item) => {
    const next = byId.get(item.id);
    byId.delete(item.id);
    return next ?? item;
  });
  return [...byId.values(), ...updated];
}

export function FinanceProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<FinanceContextValue["status"]>("loading");
  const [user, setUser] = useState<User | null>(null);
  const [identityConfirmed, setIdentityConfirmed] = useState(false);
  const [data, setData] = useState<FinanceStateSnapshot>(EMPTY);
  const [invites, setInvites] = useState<SplitGroup[]>([]);
  const [userName, setUserName] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);

  // Fonte da verdade entre renderizações: duas gravações seguidas não podem partir do mesmo estado antigo.
  const dataRef = useRef(EMPTY);
  const userRef = useRef<User | null>(null);
  const loadSeq = useRef(0);
  const loadedSeq = useRef(0);
  /** Os lançamentos vieram do servidor: com a cópia do aparelho, faltar um não quer dizer que ele não existe. */
  const hasFreshTransactions = useRef(false);
  const groupsRef = useRef<{ latest: SplitGroup[]; invites: SplitGroup[]; isFresh: boolean; stop: () => void }>({ latest: [], invites: [], isFresh: false, stop: () => {} });

  const notify = useCallback((next: Omit<Notice, "id">) => setNotice({ ...next, id: generateId("aviso") }), []);

  const show = useCallback((next: FinanceStateSnapshot) => {
    dataRef.current = next;
    setData(next);
  }, []);

  const apply = useCallback(
    (patch: Partial<FinanceStateSnapshot>) => {
      const next = { ...dataRef.current, ...patch };
      show(next);
      if (userRef.current) return;
      try {
        saveLocalState(next);
      } catch (err) {
        console.error("Erro ao salvar no aparelho:", err);
        notify({ tone: "error", text: "Não foi possível salvar neste aparelho. Verifique o espaço livre." });
      }
    },
    [notify, show]
  );

  /** Liga a escuta dos grupos; a promessa resolve na primeira resposta, e as seguintes atualizam a tela. */
  const followGroups = useCallback(
    (db: Firestore, account: User, seq: number) =>
      new Promise<void>((resolve, reject) => {
        const stop = watchGroups(
          db,
          viewerOf(account),
          accountName(account),
          (all, isFresh) => {
            if (seq !== loadSeq.current) return;
            groupsRef.current.isFresh = isFresh;
            const before = groupsRef.current.invites;
            const groups = all.filter((g) => !g.isInvite);
            groupsRef.current.latest = groups;
            groupsRef.current.invites = all.filter((g) => g.isInvite);
            setInvites(groupsRef.current.invites);
            resolve();
            if (loadedSeq.current !== seq) return;
            const news = groupNews([...dataRef.current.groups, ...before], all, account.uid);
            show({ ...dataRef.current, groups });
            if (news) notify({ tone: "success", text: news });
          },
          (err, isShared) => {
            if (isShared) {
              console.error("Erro ao buscar grupos compartilhados:", err);
              notify({ tone: "error", text: "Não deu pra carregar os grupos que outras pessoas dividiram com você." });
              return;
            }
            reject(err);
            if (seq !== loadSeq.current || loadedSeq.current !== seq || !userRef.current) return;
            console.error("Erro ao acompanhar os grupos:", err);
            notify({ tone: "error", text: "Os grupos pararam de atualizar. Recarregue a página." });
          }
        );
        groupsRef.current.stop = stop;
      }),
    [notify, show]
  );

  const load = useCallback(
    async (account: User | null, { silent = false } = {}) => {
      const seq = ++loadSeq.current;
      groupsRef.current.stop();
      groupsRef.current.isFresh = false;
      if (!silent) setStatus("loading");
      try {
        const { db } = getFirebaseServices();
        if (account && !db) throw new Error("Firestore indisponível.");
        const loaded =
          account && db
            ? await Promise.all([loadFirestoreState(db, account.uid), followGroups(db, account, seq)]).then(([state]) => ({
                ...state,
                groups: groupsRef.current.latest,
              }))
            : { ...loadLocalState(), fromCache: false };
        if (seq !== loadSeq.current) return;

        const { fromCache, ...snapshot } = loaded;
        hasFreshTransactions.current = !fromCache;
        // Grupo que chegou enquanto o resto carregava já está em `latest`.
        show(account ? { ...snapshot, groups: groupsRef.current.latest } : snapshot);
        loadedSeq.current = seq;
        setStatus("ready");

        // Sem conexão, a regra pode ter sido encerrada em outro aparelho: só avança com dado do servidor.
        if (fromCache) return;
        const extension = extendContinuous(snapshot.recurrences, snapshot.transactions, getTodayISO());
        if (extension.rules.length === 0) return;
        apply({
          recurrences: upsertById(snapshot.recurrences, extension.rules),
          transactions: [...snapshot.transactions, ...extension.transactions],
        });
        if (account && db) {
          await upsertBatchTransactionsFirestore(db, account.uid, extension.transactions, extension.rules);
        }
      } catch (err) {
        console.error("Erro ao carregar dados:", err);
        if (seq === loadSeq.current) setStatus("error");
      }
    },
    [apply, followGroups, show]
  );

  /** Envia para a nuvem sem travar a tela; sem internet, o Firestore guarda e envia depois. */
  const sync = useCallback(
    (write: (db: Firestore, uid: string) => Promise<void>) => {
      const account = userRef.current;
      const { db } = getFirebaseServices();
      if (!account || !db) return;
      write(db, account.uid).catch((err) => {
        console.error("Erro ao salvar na nuvem:", err);
        notify({ tone: "error", text: "A nuvem recusou a alteração. A tela voltou ao que está salvo." });
        void load(account, { silent: true });
      });
    },
    [load, notify]
  );

  useEffect(() => {
    const { auth } = getFirebaseServices();
    if (!auth) {
      void load(null);
      return;
    }
    let unsubscribe = () => {};
    let cancelled = false;
    const following = groupsRef.current;
    void clearPendingCache().then(() => {
      if (cancelled) return;
      unsubscribe = onAuthStateChanged(auth, (account) => {
        userRef.current = account;
        setUser(account);
        setUserName(account?.displayName ?? null);
        setInvites([]);
        setIdentityConfirmed(account !== null && hasConfirmedIdentity(account));
        show(EMPTY);
        void load(account);
      });
    });
    return () => {
      cancelled = true;
      unsubscribe();
      following.stop();
    };
  }, [load, show]);

  // Saídas e entradas que nascem dos grupos. Outra pessoa pode lançar "foi você que pagou" ou confirmar um acerto, e ela
  // não alcança as finanças de ninguém: quem grava é sempre o app da própria pessoa, ao ver o grupo mudar.
  useEffect(() => {
    if (status !== "ready") return;
    if (user && !(groupsRef.current.isFresh && hasFreshTransactions.current)) return;
    const { groups, transactions, categories } = dataRef.current;
    const changes = syncGroupTransactions(groups, transactions, categories);
    const { missing, changed, removedIds } = changes;
    if (missing.length + changed.length + removedIds.length === 0) return;
    const removed = new Set(removedIds);
    apply({ transactions: upsertById(transactions.filter((t) => !removed.has(t.id)), [...missing, ...changed]) });
    const { db } = getFirebaseServices();
    if (!user || !db) return;
    const seq = loadSeq.current;
    syncGroupTransactionsFirestore(db, user.uid, changes)
      .then((saved) => {
        if (saved.length > 0 && seq === loadSeq.current) apply({ transactions: upsertById(dataRef.current.transactions, saved) });
      })
      // Sem recarregar: a tela já está certa, e na próxima abertura o app tenta de novo.
      .catch((err) => console.error("Erro ao gravar o que veio dos grupos:", err));
  }, [apply, data.groups, data.transactions, status, user]);

  const signIn = async (request: SignInRequest) => {
    const { auth } = getFirebaseServices();
    if (!auth) return "O login ainda não foi configurado neste ambiente.";
    const problem = await signInWith(auth, request);
    // No cadastro por e-mail, o nome é gravado depois de a conta abrir.
    if (!problem) setUserName(auth.currentUser?.displayName ?? null);
    return problem;
  };

  const resetPassword = async (email: string) => {
    const { auth } = getFirebaseServices();
    return auth ? requestPasswordReset(auth, email) : "O login ainda não foi configurado neste ambiente.";
  };

  const refreshIdentity = async () => {
    if (!user) return false;
    try {
      await user.reload();
      // O token antigo ainda diz "não confirmado" por até uma hora; as rules leem o token.
      if (user.emailVerified) await user.getIdToken(true);
    } catch (err) {
      console.error("Erro ao conferir o e-mail:", err);
      return false;
    }
    setIdentityConfirmed(hasConfirmedIdentity(user));
    // Com o e-mail confirmado, aparecem os grupos que outras pessoas dividiram com ela.
    if (user.emailVerified) void load(user, { silent: true });
    return hasConfirmedIdentity(user);
  };

  const reloadAccount = async () => {
    if (!user) return;
    await user.getIdToken(true);
    setIdentityConfirmed(hasConfirmedIdentity(user));
    void load(user, { silent: true });
  };

  const saveUserName = async (name: string) => {
    if (!user) return null;
    try {
      await updateProfile(user, { displayName: name });
    } catch (err) {
      console.error("Erro ao salvar o nome:", err);
      return "Não deu pra salvar o nome. Confira a internet e tente de novo.";
    }
    setUserName(name);
    return null;
  };

  const readInvite = useCallback(async (inviteId: string) => {
    const { db } = getFirebaseServices();
    return db ? readInviteFirestore(db, inviteId) : null;
  }, []);

  const joinGroup = async (invite: GroupInvite, who: { memberId: string } | { name: string }) => {
    const { db } = getFirebaseServices();
    if (!user || !db) return "Entre na sua conta primeiro.";
    try {
      await joinGroupFirestore(db, viewerOf(user), invite, who);
      // Quem entrou pelo celular ainda não tem nome: vale o que acabou de escolher.
      const name = "name" in who ? who.name : invite.people.find((p) => p.id === who.memberId)?.name;
      if (!userName && name) void saveUserName(name);
      return null;
    } catch (err) {
      console.error("Erro ao entrar no grupo:", err);
      return "Não deu pra entrar. O nome pode já ter dono, ou o link mudou. Peça um novo pra quem chamou.";
    }
  };

  const logout = async () => {
    if (
      !(await allWritesSent()) &&
      !window.confirm("Há lançamentos que ainda não foram pra nuvem. Se sair agora, eles serão perdidos. Sair mesmo assim?")
    ) {
      return;
    }
    await signOutAndClear();
  };

  const deleteAccount = async (password: string) => {
    const { db } = getFirebaseServices();
    if (!user || !db) return "Entre na conta que você quer excluir.";
    const { confirmed, error } = await confirmIdentity(user, password);
    if (!confirmed) return error;
    try {
      // Os dados primeiro: sem a conta, as rules não deixam mais apagar.
      const { claims } = await user.getIdTokenResult();
      await deleteAccountDataFirestore(db, viewerOf(user), claims);
      await deleteUser(user);
    } catch (err) {
      console.error("Erro ao excluir a conta:", err);
      return "A exclusão não terminou. Confira a internet e tente de novo.";
    }
    await signOutAndClear("/exclusao-de-dados#concluida");
    return null;
  };

  const addVariableTransaction = (input: NewTransaction) => {
    const tx: Transaction = {
      ...input,
      id: generateId("tx"),
      competenceMonth: input.dateISO.slice(0, 7),
      createdAtISO: new Date().toISOString(),
    };
    apply({ transactions: [tx, ...dataRef.current.transactions] });
    sync((db, uid) => upsertTransactionFirestore(db, uid, tx));
    return tx;
  };

  const addFixedTransactionSeries = (input: CreateFixedSeriesInput) => {
    const { rule, transactions: series } = buildFixedSeries(input);
    apply({
      recurrences: [rule, ...dataRef.current.recurrences],
      transactions: [...series, ...dataRef.current.transactions],
    });
    sync((db, uid) => upsertBatchTransactionsFirestore(db, uid, series, [rule]));
  };

  const updateTransaction = (edited: Transaction, scope: EditScope = "single") => {
    const { changed, rule } = applyEdit(dataRef.current.transactions, dataRef.current.recurrences, edited, scope);
    const rules = rule ? [rule] : [];
    apply({
      transactions: upsertById(dataRef.current.transactions, changed),
      recurrences: upsertById(dataRef.current.recurrences, rules),
    });
    sync((db, uid) => upsertBatchTransactionsFirestore(db, uid, changed, rules));
  };

  const toggleTransactionStatus = (txId: string) => {
    const target = dataRef.current.transactions.find((t) => t.id === txId);
    if (target) updateTransaction({ ...target, status: target.status === "paid" ? "pending" : "paid" });
  };

  const setTransactionsStatus = (txIds: string[], status: TransactionStatus) => {
    const ids = new Set(txIds);
    const changed = dataRef.current.transactions.filter((t) => ids.has(t.id) && t.status !== status).map((t) => ({ ...t, status }));
    apply({ transactions: upsertById(dataRef.current.transactions, changed) });
    sync((db, uid) => upsertBatchTransactionsFirestore(db, uid, changed));
  };

  const addCardPurchase = (input: CardPurchaseInput) => {
    const created = buildCardPurchase(input);
    apply({ transactions: [...created, ...dataRef.current.transactions] });
    sync((db, uid) => upsertBatchTransactionsFirestore(db, uid, created));
    return created;
  };

  const saveCard = (card: Card) => {
    apply({ cards: upsertById(dataRef.current.cards, [card]) });
    sync((db, uid) => upsertCardFirestore(db, uid, card));
  };

  const removeCard = (cardId: string) => {
    apply({ cards: dataRef.current.cards.filter((c) => c.id !== cardId) });
    sync((db, uid) => deleteCardFirestore(db, uid, cardId));
  };

  const importStatement = (items: ImportItem[]) => {
    const createdAtISO = new Date().toISOString();
    const created = items
      .filter((item) => item.kind === "new")
      .map((item): Transaction => ({
        id: item.id,
        type: item.amountCents > 0 ? "income" : "expense",
        nature: "variable",
        title: item.title,
        amountCents: Math.abs(item.amountCents),
        dateISO: item.dateISO,
        competenceMonth: item.dateISO.slice(0, 7),
        status: "paid",
        categoryId: item.categoryId,
        createdAtISO,
      }));
    const settledIds = items.flatMap((item) => (item.kind === "settle" ? item.bill.transactions.map((t) => t.id) : []));
    apply({ transactions: [...created, ...dataRef.current.transactions] });
    sync((db, uid) => upsertBatchTransactionsFirestore(db, uid, created));
    if (settledIds.length > 0) setTransactionsStatus(settledIds, "paid");
    notify({
      tone: "success",
      text: `Extrato lançado: ${items.length} ${items.length === 1 ? "linha" : "linhas"}.`,
      action: {
        label: "Desfazer",
        run: () => {
          const ids = new Set(created.map((t) => t.id));
          apply({ transactions: dataRef.current.transactions.filter((t) => !ids.has(t.id)) });
          sync((db, uid) => deleteTransactionsFirestore(db, uid, [...ids]));
          if (settledIds.length > 0) setTransactionsStatus(settledIds, "pending");
        },
      },
    });
  };

  const deleteTransaction = (txId: string, scope: EditScope = "single") => {
    const { transactions, recurrences } = dataRef.current;
    const target = transactions.find((t) => t.id === txId);
    if (!target) return;

    const removed = transactions.filter(
      (t) =>
        t.id === txId ||
        (scope === "future" &&
          target.recurrenceId !== undefined &&
          t.recurrenceId === target.recurrenceId &&
          (t.installmentIndex ?? 0) >= (target.installmentIndex ?? 0))
    );
    const removedIds = new Set(removed.map((t) => t.id));
    // Excluir "este e os próximos" encerra a regra, senão o fixo sem prazo voltaria a ser gerado.
    const previousRules = scope === "future" ? recurrences.filter((r) => r.id === target.recurrenceId) : [];
    const endedRules = previousRules.map((r) => ({ ...r, active: false }));

    apply({
      transactions: transactions.filter((t) => !removedIds.has(t.id)),
      recurrences: upsertById(recurrences, endedRules),
    });
    sync((db, uid) => deleteTransactionsFirestore(db, uid, [...removedIds], endedRules));

    notify({
      tone: "success",
      text: removed.length === 1 ? `"${target.title}" excluído.` : `"${target.title}" excluído em ${removed.length} meses.`,
      action: {
        label: "Desfazer",
        run: () => {
          apply({
            transactions: upsertById(dataRef.current.transactions, removed),
            recurrences: upsertById(dataRef.current.recurrences, previousRules),
          });
          sync((db, uid) => upsertBatchTransactionsFirestore(db, uid, removed, previousRules));
        },
      },
    });
  };

  const saveCategory = (category: Category) => {
    apply({ categories: upsertById(dataRef.current.categories, [category]) });
    sync((db, uid) => upsertCategoryFirestore(db, uid, category));
  };

  const removeCategory = (categoryId: string) => {
    apply({ categories: dataRef.current.categories.filter((c) => c.id !== categoryId) });
    sync((db, uid) => deleteCategoryFirestore(db, uid, categoryId));
  };

  const groupActions = useGroupActions({ dataRef, userRef, apply, sync, notify });

  const importFullBackup = async (snapshot: FinanceStateSnapshot) => {
    const { db } = getFirebaseServices();
    if (user && db) {
      await restoreBackupFirestore(db, user.uid, accountName(user), snapshot);
      await load(user, { silent: true });
    } else {
      apply(snapshot);
    }
  };

  return (
    <FinanceContext.Provider
      value={{
        ...data,
        status,
        user,
        storageMode: user ? "firebase" : "local",
        firebaseConfigured: isFirebaseConfigured,
        notice,
        notify,
        dismissNotice: () => setNotice(null),
        retryLoad: () => void load(user),
        signIn,
        resetPassword,
        myContacts: user ? viewerOf(user).contacts : [],
        invites,
        readInvite,
        joinGroup,
        userName,
        saveUserName,
        reloadAccount,
        identityConfirmed,
        refreshIdentity,
        logout,
        deleteAccount,
        addVariableTransaction,
        addFixedTransactionSeries,
        updateTransaction,
        toggleTransactionStatus,
        setTransactionsStatus,
        addCardPurchase,
        saveCard,
        removeCard,
        deleteTransaction,
        importStatement,
        saveCategory,
        removeCategory,
        ...groupActions,
        importFullBackup,
        resetDemoData: () => apply(buildInitialSeedData()),
        startEmpty: () => apply({ ...EMPTY, categories: STARTER_CATEGORIES }),
      }}
    >
      {children}
    </FinanceContext.Provider>
  );
}

export function useFinance() {
  const ctx = useContext(FinanceContext);
  if (!ctx) throw new Error("useFinance deve ser usado dentro de FinanceProvider");
  return ctx;
}
