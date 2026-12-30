import {
  arrayRemove, arrayUnion, collection, deleteDoc, deleteField, doc, FieldPath, getDocs, getDocsFromServer, onSnapshot, query, setDoc,
  updateDoc, where, type DocumentData, type Firestore,
} from "firebase/firestore";
import type { GroupExpense, GroupMember, GroupPayment, SettlementTransfer, SplitGroup } from "@/types/finance";

/** Quem está olhando. O e-mail só vem se foi confirmado: é ele que dá acesso aos grupos dos outros. */
export interface Viewer {
  uid: string;
  email: string | null;
}

interface GroupDoc {
  id: string;
  name: string;
  description?: string;
  ownerUid: string;
  memberUids: string[];
  createdAtISO: string;
  status: SplitGroup["status"];
  members: { id: string; name: string; pixKey?: string }[];
  memberEmails: string[];
  memberIdByKey: Record<string, string>;
  profiles: Record<string, { shareName?: string; pixKey?: string }>;
  expenseById: Record<string, GroupExpense>;
  paymentById: Record<string, GroupPayment>;
  plan?: Record<string, SettlementTransfer>;
}

export const normalizeEmail = (email: string) => email.trim().toLowerCase();
const groupRef = (db: Firestore, groupId: string) => doc(db, "groups", groupId);

export function toGroupDoc(group: SplitGroup, uid: string, ownerName: string): GroupDoc {
  const me = group.members.find((m) => m.isCurrentUser);
  const byEmail = new Map(group.members.filter((m) => m.email && m !== me).map((m) => [normalizeEmail(m.email!), m.id]));
  return {
    id: group.id,
    name: group.name,
    description: group.description || undefined,
    ownerUid: uid,
    memberUids: [uid],
    createdAtISO: group.createdAtISO,
    status: group.plan ? "settled" : "open",
    members: group.members.map((m) =>
      m === me ? { id: m.id, name: m.shareName || ownerName } : { id: m.id, name: m.name, pixKey: m.pixKey }
    ),
    memberEmails: [...byEmail.keys()],
    memberIdByKey: { ...Object.fromEntries(byEmail), [uid]: me?.id ?? "" },
    profiles: me ? { [me.id]: { shareName: me.shareName || undefined, pixKey: me.pixKey || undefined } } : {},
    expenseById: Object.fromEntries(group.expenses.map((e) => [e.id, e])),
    paymentById: Object.fromEntries((group.payments ?? []).map((p) => [p.id, p])),
    plan: group.plan,
  };
}

/** Uma regra não confere o interior de uma lista: item quebrado por outra conta não pode derrubar a tela. */
const isUsableExpense = (e: GroupExpense) =>
  Number.isInteger(e?.amountCents) &&
  Array.isArray(e.shares) &&
  e.shares.every((s) => typeof s?.memberId === "string" && Number.isInteger(s.amountCents) && s.amountCents >= 0);

/** O documento visto por uma pessoa: ela é "Você", e os outros aparecem pelo nome. */
export function fromGroupDoc(data: DocumentData, viewer: Viewer): SplitGroup {
  const base = {
    id: data.id as string,
    name: data.name as string,
    description: data.description as string | undefined,
    ownerUid: data.ownerUid as string,
    createdAtISO: data.createdAtISO as string,
  };
  if (!data.memberIdByKey) {
    // Grupo antigo, em listas: só o dono tinha acesso, e "Você" era ele.
    return { ...base, status: "open", members: data.members, expenses: data.expenses ?? [], payments: data.payments ?? [] };
  }

  const group = data as GroupDoc;
  const myId = group.memberIdByKey[viewer.uid] ?? (viewer.email ? group.memberIdByKey[viewer.email] : undefined);
  const emails = new Map(Object.entries(group.memberIdByKey).filter(([key]) => key !== group.ownerUid).map(([key, id]) => [id, key]));
  const ownerMemberId = group.memberIdByKey[group.ownerUid];
  return {
    ...base,
    ownerMemberId,
    status: group.status,
    plan: group.plan,
    members: group.members.map((m): GroupMember => {
      const profile = group.profiles[m.id];
      const isMe = m.id === myId;
      const shareName = profile?.shareName ?? (isMe ? m.name : undefined);
      return {
        id: m.id,
        name: isMe ? "Você" : (shareName ?? m.name),
        shareName,
        pixKey: profile?.pixKey ?? m.pixKey,
        email: emails.get(m.id),
        hasAccess: emails.has(m.id) || m.id === ownerMemberId,
        ...(isMe && { isCurrentUser: true }),
      };
    }),
    expenses: Object.values(group.expenseById).filter(isUsableExpense),
    payments: Object.values(group.paymentById),
  };
}

const ownGroups = (db: Firestore, uid: string) => query(collection(db, "groups"), where("memberUids", "array-contains", uid));
const sharedGroups = (db: Firestore, email: string) =>
  query(collection(db, "groups"), where("memberEmails", "array-contains", email));
const newestFirst = (a: SplitGroup, b: SplitGroup) => b.createdAtISO.localeCompare(a.createdAtISO) || a.id.localeCompare(b.id);

/**
 * Acompanha os grupos da pessoa e os que dividem com ela. `onGroups` só é chamado quando as duas buscas
 * responderam, para a tela não mostrar metade.
 */
export function watchGroups(
  db: Firestore,
  viewer: Viewer,
  ownerName: string,
  onGroups: (groups: SplitGroup[]) => void,
  /** Sem os grupos dos outros, o resto segue: `isShared` diz qual das duas buscas falhou. */
  onError: (error: Error, isShared: boolean) => void
): () => void {
  const sources = [ownGroups(db, viewer.uid), ...(viewer.email ? [sharedGroups(db, viewer.email)] : [])];
  const results: (SplitGroup[] | undefined)[] = sources.map(() => undefined);
  const converting = new Set<string>();

  const emit = () => {
    if (results.some((r) => r === undefined)) return;
    onGroups([...new Map(results.flatMap((r) => r ?? []).map((g) => [g.id, g])).values()].sort(newestFirst));
  };

  const stops = sources.map((source, i) =>
    onSnapshot(
      source,
      (snap) => {
        results[i] = snap.docs.map((d) => fromGroupDoc(d.data(), viewer));
        emit();
        if (snap.metadata.fromCache) return;
        for (const d of snap.docs) {
          if (d.data().memberIdByKey || converting.has(d.id)) continue;
          converting.add(d.id);
          setDoc(d.ref, toGroupDoc(fromGroupDoc(d.data(), viewer), viewer.uid, ownerName)).catch((err) =>
            console.error("Erro ao converter grupo antigo:", err)
          );
        }
      },
      (err) => {
        onError(err, i > 0);
        if (i === 0) return;
        results[i] ??= [];
        emit();
      }
    )
  );
  return () => stops.forEach((stop) => stop());
}

export async function createGroupFirestore(db: Firestore, uid: string, ownerName: string, group: SplitGroup) {
  await setDoc(groupRef(db, group.id), toGroupDoc(group, uid, ownerName));
}

export async function deleteGroupFirestore(db: Firestore, groupId: string) {
  await deleteDoc(groupRef(db, groupId));
}

const change = (id: string, byUid: string) => ({ id, byUid });

/** `null` apaga. Muda só este gasto: o que outra pessoa lançar ao mesmo tempo continua lá. */
export async function setGroupExpenseFirestore(
  db: Firestore, uid: string, groupId: string, expenseId: string, expense: GroupExpense | null
) {
  await updateDoc(
    groupRef(db, groupId),
    new FieldPath("expenseById", expenseId), expense ? { ...expense, byUid: uid } : deleteField(),
    "lastChange", change(expenseId, uid)
  );
}

export async function setGroupPaymentFirestore(
  db: Firestore, uid: string, groupId: string, paymentId: string, payment: GroupPayment | null
) {
  await updateDoc(
    groupRef(db, groupId),
    new FieldPath("paymentById", paymentId), payment ? { ...payment, byUid: uid } : deleteField(),
    "lastChange", change(paymentId, uid)
  );
}

/** Tudo em uma gravação: sem internet, uma segunda esperaria a primeira e se perderia ao fechar o app. */
export async function addGroupMembersFirestore(db: Firestore, groupId: string, members: GroupMember[]) {
  const invited = members.flatMap((m) => (m.email ? [{ id: m.id, email: normalizeEmail(m.email) }] : []));
  const access = invited.flatMap(({ id, email }) => [new FieldPath("memberIdByKey", email), id]);
  await updateDoc(
    groupRef(db, groupId),
    "members", arrayUnion(...members.map(({ id, name, pixKey }) => ({ id, name, ...(pixKey && { pixKey }) }))),
    ...(invited.length > 0 ? ["memberEmails", arrayUnion(...invited.map((m) => m.email)), ...access] : [])
  );
}

/** Troca, dá ou tira (`next` nulo) o acesso de um participante. As duas gravações entram na fila em ordem. */
export async function setMemberAccessFirestore(
  db: Firestore, groupId: string, memberId: string, previous: string | null, next: string | null
) {
  const ref = groupRef(db, groupId);
  await Promise.all([
    previous && updateDoc(ref, "memberEmails", arrayRemove(previous), new FieldPath("memberIdByKey", previous), deleteField()),
    next && updateDoc(ref, "memberEmails", arrayUnion(next), new FieldPath("memberIdByKey", next), memberId),
  ]);
}

/** Sai do grupo de outra pessoa: tira o e-mail, o nome e o Pix que ela mesma informou. */
export async function leaveGroupFirestore(db: Firestore, groupId: string, memberId: string, email: string) {
  await updateDoc(
    groupRef(db, groupId),
    "memberEmails", arrayRemove(email),
    new FieldPath("memberIdByKey", email), deleteField(),
    new FieldPath("profiles", memberId), deleteField()
  );
}

export async function setGroupProfileFirestore(
  db: Firestore, groupId: string, memberId: string, profile: { shareName?: string; pixKey?: string }
) {
  await updateDoc(groupRef(db, groupId), new FieldPath("profiles", memberId), profile);
}

export async function setGroupPlanFirestore(db: Firestore, groupId: string, plan: Record<string, SettlementTransfer> | null) {
  await updateDoc(groupRef(db, groupId), { status: plan ? "settled" : "open", plan: plan ?? deleteField() });
}

/** Cópia restaurada nunca mexe em grupo que está na nuvem, nem devolve acesso a quem estava na cópia. */
export async function restoreGroupsFirestore(db: Firestore, uid: string, ownerName: string, groups: SplitGroup[]) {
  const existing = new Set((await getDocs(ownGroups(db, uid))).docs.map((d) => d.id));
  for (const group of groups) {
    // O id da cópia pode pertencer ao grupo de outra conta: nesse caso o grupo volta com id próprio.
    const id = `${group.id}_${uid}`;
    if (existing.has(group.id) || existing.has(id)) continue;
    const members = group.members.map((m) => ({ ...m, email: undefined }));
    await createGroupFirestore(db, uid, ownerName, { ...group, id, members });
  }
}

/** Na exclusão da conta: apaga os grupos da pessoa e sai dos grupos dos outros. */
export async function removeFromAllGroups(db: Firestore, viewer: Viewer) {
  for (const d of (await getDocsFromServer(ownGroups(db, viewer.uid))).docs) await deleteDoc(d.ref);
  if (!viewer.email) return;
  for (const d of (await getDocsFromServer(sharedGroups(db, viewer.email))).docs) {
    await leaveGroupFirestore(db, d.id, (d.data() as GroupDoc).memberIdByKey[viewer.email], viewer.email);
  }
}
