import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  getDocsFromServer,
  query,
  setDoc,
  where,
  writeBatch,
  type Firestore,
  type WriteBatch,
} from "firebase/firestore";
import { quotaDay } from "@/lib/finance/receipt";
import { receiptQuotaKey, type IdentityClaims } from "@/lib/finance/receiptQuotaKey";
import { buildInitialSeedData, STARTER_CATEGORIES } from "@/lib/storage/seed";
import type { Category, RecurrenceRule, SplitGroup, Transaction } from "@/types/finance";

const LOCAL_STORAGE_KEY = "fluxofin_state_v1";

export interface FinanceStateSnapshot {
  categories: Category[];
  recurrences: RecurrenceRule[];
  transactions: Transaction[];
  groups: SplitGroup[];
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
): Promise<FinanceStateSnapshot & { fromCache: boolean }> {
  const [catSnap, recSnap, txSnap, grpSnap] = await Promise.all([
    getDocs(collection(db, "users", uid, "categories")),
    getDocs(collection(db, "users", uid, "recurrences")),
    getDocs(collection(db, "users", uid, "transactions")),
    getDocs(query(collection(db, "groups"), where("memberUids", "array-contains", uid))),
  ]);

  let categories = catSnap.docs.map((d) => d.data() as Category);
  if (categories.length === 0) {
    // Sem conexão e sem cópia no aparelho: vazio aqui não quer dizer conta nova.
    if (catSnap.metadata.fromCache) throw new Error("Sem conexão para carregar os dados da conta.");
    categories = STARTER_CATEGORIES;
    const batch = writeBatch(db);
    for (const cat of categories) {
      batch.set(doc(db, "users", uid, "categories", cat.id), cat);
    }
    await batch.commit();
  }

  const recurrences = recSnap.docs.map((d) => d.data() as RecurrenceRule);
  const transactions = txSnap.docs.map((d) => d.data() as Transaction);
  const groups = grpSnap.docs.map((d) => d.data() as SplitGroup);

  return { categories, recurrences, transactions, groups, fromCache: txSnap.metadata.fromCache };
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

export async function restoreBackupFirestore(db: Firestore, uid: string, snapshot: FinanceStateSnapshot) {
  await commitInBatches(
    db,
    snapshot.categories.map((cat) => (b: WriteBatch) => b.set(doc(db, "users", uid, "categories", cat.id), cat))
  );
  await upsertBatchTransactionsFirestore(db, uid, snapshot.transactions, snapshot.recurrences);

  const current = await getDocs(query(collection(db, "groups"), where("memberUids", "array-contains", uid)));
  const access = new Map(current.docs.map((d) => [d.id, d.data() as SplitGroup]));
  for (const group of snapshot.groups) {
    // O id da cópia pode pertencer ao grupo de outra conta: nesse caso o grupo volta com id próprio.
    const id = access.has(group.id) ? group.id : `${group.id}_${uid}`;
    const { ownerUid = uid, memberUids = [uid] } = access.get(id) ?? {};
    await setDoc(doc(db, "groups", id), { ...group, id, ownerUid, memberUids });
  }
}

export async function upsertCategoryFirestore(db: Firestore, uid: string, category: Category) {
  await setDoc(doc(db, "users", uid, "categories", category.id), category);
}

export async function deleteCategoryFirestore(db: Firestore, uid: string, categoryId: string) {
  await deleteDoc(doc(db, "users", uid, "categories", categoryId));
}

export async function upsertGroupFirestore(db: Firestore, uid: string, group: SplitGroup) {
  const payload: SplitGroup = {
    ...group,
    ownerUid: group.ownerUid ?? uid,
    memberUids: Array.from(new Set([...(group.memberUids ?? []), uid])),
  };
  await setDoc(doc(db, "groups", group.id), payload);
}

export async function deleteGroupFirestore(db: Firestore, groupId: string) {
  await deleteDoc(doc(db, "groups", groupId));
}

/** Apaga tudo da pessoa. Pode ser repetida se parar no meio. O contador de leituras de hoje fica: as rules o protegem. */
export async function deleteAccountDataFirestore(db: Firestore, uid: string, claims: IdentityClaims) {
  const quotaKey = await receiptQuotaKey(claims);
  const personal = (name: string) => getDocsFromServer(collection(db, "users", uid, name));
  const [transactions, recurrences, categories, oldUsage, groups, quotaDays] = await Promise.all([
    personal("transactions"),
    personal("recurrences"),
    personal("categories"),
    personal("usage"),
    getDocsFromServer(query(collection(db, "groups"), where("ownerUid", "==", uid))),
    quotaKey ? getDocsFromServer(collection(db, "receiptUsage", quotaKey, "days")) : null,
  ]);
  const today = quotaDay();
  const refs = [
    ...[transactions, recurrences, categories, oldUsage, groups].flatMap((snap) => snap.docs),
    ...(quotaDays?.docs.filter((d) => d.id < today) ?? []),
  ].map((d) => d.ref);
  await commitInBatches(
    db,
    refs.map((ref) => (b: WriteBatch) => b.delete(ref))
  );
}
