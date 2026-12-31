import {
  collection,
  deleteDoc,
  doc,
  getDocFromServer,
  getDocs,
  getDocsFromServer,
  setDoc,
  writeBatch,
  type Firestore,
  type WriteBatch,
} from "firebase/firestore";
import { removeFromAllGroups, restoreGroupsFirestore, type Viewer } from "@/lib/storage/groupStore";
import { quotaDay } from "@/lib/finance/receipt";
import { receiptQuotaKey, type IdentityClaims } from "@/lib/finance/receiptQuotaKey";
import { buildInitialSeedData, STARTER_CATEGORIES } from "@/lib/storage/seed";
import type { Card, Category, RecurrenceRule, SplitGroup, Transaction } from "@/types/finance";

const LOCAL_STORAGE_KEY = "fluxofin_state_v1";

export interface FinanceStateSnapshot {
  categories: Category[];
  recurrences: RecurrenceRule[];
  transactions: Transaction[];
  groups: SplitGroup[];
  cards: Card[];
}

export function loadLocalState(): FinanceStateSnapshot {
  if (typeof window === "undefined") {
    return buildInitialSeedData();
  }
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) {
      const seed = buildInitialSeedData();
      saveLocalState(seed);
      return seed;
    }
    const parsed = JSON.parse(raw) as Partial<FinanceStateSnapshot>;
    return {
      categories: parsed.categories?.length ? parsed.categories : STARTER_CATEGORIES,
      recurrences: parsed.recurrences ?? [],
      transactions: parsed.transactions ?? [],
      groups: parsed.groups ?? [],
      cards: parsed.cards ?? [],
    };
  } catch {
    return buildInitialSeedData();
  }
}

export function saveLocalState(snapshot: FinanceStateSnapshot) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(snapshot));
}

// ============================================================
// Operações Firebase Firestore (quando autenticado)
// ============================================================

const MAX_WRITES_PER_BATCH = 450; // o Firestore aceita até 500

async function commitInBatches(db: Firestore, writes: ((batch: WriteBatch) => void)[]) {
  for (let i = 0; i < writes.length; i += MAX_WRITES_PER_BATCH) {
    const batch = writeBatch(db);
    for (const write of writes.slice(i, i + MAX_WRITES_PER_BATCH)) write(batch);
    await batch.commit();
  }
}

export async function loadFirestoreState(
  db: Firestore,
  uid: string
): Promise<Omit<FinanceStateSnapshot, "groups"> & { fromCache: boolean }> {
  const [catSnap, recSnap, txSnap, cardSnap] = await Promise.all([
    getDocs(collection(db, "users", uid, "categories")),
    getDocs(collection(db, "users", uid, "recurrences")),
    getDocs(collection(db, "users", uid, "transactions")),
    getDocs(collection(db, "users", uid, "cards")),
  ]);

  let categories = catSnap.docs.map((d) => d.data() as Category);
  if (categories.length === 0) {
    // Sem conexão e sem cópia no aparelho: vazio aqui não quer dizer conta nova.
    if (catSnap.metadata.fromCache) throw new Error("Sem conexão pra carregar os dados da conta.");
    categories = STARTER_CATEGORIES;
    const batch = writeBatch(db);
    for (const cat of categories) {
      batch.set(doc(db, "users", uid, "categories", cat.id), cat);
    }
    await batch.commit();
  }

  const recurrences = recSnap.docs.map((d) => d.data() as RecurrenceRule);
  const transactions = txSnap.docs.map((d) => d.data() as Transaction);

  const cards = cardSnap.docs.map((d) => d.data() as Card);

  return { categories, recurrences, transactions, cards, fromCache: txSnap.metadata.fromCache };
}

export async function upsertTransactionFirestore(db: Firestore, uid: string, tx: Transaction) {
  await setDoc(doc(db, "users", uid, "transactions", tx.id), tx);
}

export async function upsertBatchTransactionsFirestore(
  db: Firestore,
  uid: string,
  txs: Transaction[],
  rules: RecurrenceRule[] = []
) {
  await commitInBatches(db, [
    ...rules.map((rule) => (b: WriteBatch) => b.set(doc(db, "users", uid, "recurrences", rule.id), rule)),
    ...txs.map((tx) => (b: WriteBatch) => b.set(doc(db, "users", uid, "transactions", tx.id), tx)),
  ]);
}

/**
 * Grava o que veio dos grupos e devolve o que já existia: outro aparelho da pessoa pode ter criado antes,
 * com a categoria que ela escolheu, e isso não pode ser trocado pelo padrão.
 */
export async function syncGroupTransactionsFirestore(
  db: Firestore,
  uid: string,
  { missing, changed, removedIds }: { missing: Transaction[]; changed: Transaction[]; removedIds: string[] }
): Promise<Transaction[]> {
  const ref = (id: string) => doc(db, "users", uid, "transactions", id);
  const saved = (await Promise.all(missing.map((tx) => getDocFromServer(ref(tx.id))))).flatMap((snap) =>
    snap.exists() ? [snap.data() as Transaction] : []
  );
  const savedIds = new Set(saved.map((tx) => tx.id));
  await commitInBatches(db, [
    ...[...missing.filter((tx) => !savedIds.has(tx.id)), ...changed].map((tx) => (b: WriteBatch) => b.set(ref(tx.id), tx)),
    ...removedIds.map((id) => (b: WriteBatch) => b.delete(ref(id))),
  ]);
  return saved;
}

export async function deleteTransactionsFirestore(
  db: Firestore,
  uid: string,
  txIds: string[],
  rules: RecurrenceRule[] = []
) {
  await commitInBatches(db, [
    ...rules.map((rule) => (b: WriteBatch) => b.set(doc(db, "users", uid, "recurrences", rule.id), rule)),
    ...txIds.map((id) => (b: WriteBatch) => b.delete(doc(db, "users", uid, "transactions", id))),
  ]);
}

export async function restoreBackupFirestore(
  db: Firestore,
  uid: string,
  ownerName: string,
  snapshot: FinanceStateSnapshot
) {
  await commitInBatches(db, [
    ...snapshot.categories.map((cat) => (b: WriteBatch) => b.set(doc(db, "users", uid, "categories", cat.id), cat)),
    ...snapshot.cards.map((card) => (b: WriteBatch) => b.set(doc(db, "users", uid, "cards", card.id), card)),
  ]);
  await upsertBatchTransactionsFirestore(db, uid, snapshot.transactions, snapshot.recurrences);
  await restoreGroupsFirestore(db, uid, ownerName, snapshot.groups);
}

export async function upsertCategoryFirestore(db: Firestore, uid: string, category: Category) {
  await setDoc(doc(db, "users", uid, "categories", category.id), category);
}

export async function deleteCategoryFirestore(db: Firestore, uid: string, categoryId: string) {
  await deleteDoc(doc(db, "users", uid, "categories", categoryId));
}

export async function upsertCardFirestore(db: Firestore, uid: string, card: Card) {
  await setDoc(doc(db, "users", uid, "cards", card.id), card);
}

export async function deleteCardFirestore(db: Firestore, uid: string, cardId: string) {
  await deleteDoc(doc(db, "users", uid, "cards", cardId));
}

/** Apaga tudo da pessoa. Pode ser repetida se parar no meio. O contador de leituras de hoje fica: as rules o protegem. */
export async function deleteAccountDataFirestore(db: Firestore, viewer: Viewer, claims: IdentityClaims) {
  const { uid } = viewer;
  const quotaKey = await receiptQuotaKey(claims);
  const personal = (name: string) => getDocsFromServer(collection(db, "users", uid, name));
  const [transactions, recurrences, categories, cards, oldUsage, quotaDays] = await Promise.all([
    personal("transactions"),
    personal("recurrences"),
    personal("categories"),
    personal("cards"),
    personal("usage"),
    quotaKey ? getDocsFromServer(collection(db, "receiptUsage", quotaKey, "days")) : null,
  ]);
  await removeFromAllGroups(db, viewer);
  const today = quotaDay();
  const refs = [
    ...[transactions, recurrences, categories, cards, oldUsage].flatMap((snap) => snap.docs),
    ...(quotaDays?.docs.filter((d) => d.id < today) ?? []),
  ].map((d) => d.ref);
  await commitInBatches(
    db,
    refs.map((ref) => (b: WriteBatch) => b.delete(ref))
  );
}
