import {
  arrayRemove, arrayUnion, collection, deleteDoc, deleteField, doc, FieldPath, getDocFromServer, getDocs, getDocsFromServer,
  onSnapshot, query, runTransaction, setDoc, Timestamp, updateDoc, where, writeBatch, type DocumentData, type Firestore,
} from "firebase/firestore";
import type { GroupExpense, GroupMember, GroupPayment, SettlementTransfer, SplitGroup, Transaction } from "@/types/finance";

/** Quem está olhando. Só contato confirmado, o e-mail antes do celular: é ele que dá acesso aos grupos dos outros. */
export interface Viewer {
  uid: string;
  contacts: string[];
}

/** O que o dono anota de alguém. */
export type MemberNotes = Pick<GroupMember, "name" | "pixKey" | "extraContact">;

/** O que cada pessoa diz de si. */
export type MemberProfile = Pick<GroupMember, "shareName" | "pixKey" | "extraContact">;

interface GroupDoc {
  id: string;
  name: string;
  description?: string;
  ownerUid: string;
  memberUids: string[];
  createdAtISO: string;
  status: SplitGroup["status"];
  members: { id: string; name: string; pixKey?: string; extraContact?: string }[];
  /** E-mails e celulares; o nome é de quando só havia e-mail. */
  memberEmails: string[];
  memberIdByKey: Record<string, string>;
  profiles: Record<string, MemberProfile>;
  expenseById: Record<string, GroupExpense>;
  paymentById: Record<string, GroupPayment>;
  plan?: Record<string, SettlementTransfer>;
  pendingByKey?: Record<string, string>;
  invite?: { id: string; expiresAt: Timestamp };
}

const groupRef = (db: Firestore, groupId: string) => doc(db, "groups", groupId);
const inviteRef = (db: Firestore, inviteId: string) => doc(db, "groupInvites", inviteId);

export function toGroupDoc(group: SplitGroup, uid: string, ownerName: string): GroupDoc {
  const me = group.members.find((m) => m.isCurrentUser);
  const byContact = new Map(group.members.flatMap((m) => (m.contact && m !== me ? [[m.contact, m.id]] : [])));
  return {
    id: group.id,
    name: group.name,
    description: group.description || undefined,
    ownerUid: uid,
    memberUids: [uid],
    createdAtISO: group.createdAtISO,
    status: group.plan ? "settled" : "open",
    members: group.members.map((m) =>
      m === me ? { id: m.id, name: m.shareName || ownerName } : { id: m.id, name: m.name, pixKey: m.pixKey, extraContact: m.extraContact }
    ),
    memberEmails: [...byContact.keys()],
    pendingByKey: Object.fromEntries(byContact),
    memberIdByKey: { ...Object.fromEntries(byContact), [uid]: me?.id ?? "" },
    profiles: me ? { [me.id]: { shareName: me.shareName || undefined, pixKey: me.pixKey || undefined, extraContact: me.extraContact } } : {},
    expenseById: Object.fromEntries(group.expenses.map((e) => [e.id, e])),
    paymentById: Object.fromEntries((group.payments ?? []).map((p) => [p.id, p])),
    plan: group.plan,
  };
}

// As rules não conferem o interior de listas nem o conteúdo de um grupo novo, e qualquer conta pode pôr o e-mail de
// alguém em um grupo: item quebrado ou de participante que não existe fica de fora, em vez de derrubar a tela.
const isCents = (value: unknown) => Number.isInteger(value) && (value as number) >= 0;
const areTexts = (...values: unknown[]) => values.every((v) => typeof v === "string");
const areOptionalTexts = (...values: unknown[]) => values.every((v) => v === undefined || typeof v === "string");
/** As rules só conferem o formato: 2026-99-99 passa por elas e quebraria ao virar texto. */
const isDate = (value: unknown) =>
  typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));
const isUsableMember = (m: GroupDoc["members"][number]) => areTexts(m?.id, m?.name) && areOptionalTexts(m.pixKey, m.extraContact);
const isUsableTransfer = (t: SettlementTransfer, ids: Set<string>) =>
  isCents(t?.amountCents) && ids.has(t.fromMemberId) && ids.has(t.toMemberId);
const isUsablePayment = (p: GroupPayment, ids: Set<string>) =>
  isUsableTransfer(p, ids) &&
  areTexts(p.id) &&
  isDate(p.dateISO) &&
  areOptionalTexts(p.status, p.via, p.transactionId, p.byUid) &&
  (p.reasons === undefined || (Array.isArray(p.reasons) && areTexts(...p.reasons)));
const isUsableExpense = (e: GroupExpense, ids: Set<string>) =>
  isCents(e?.amountCents) &&
  areTexts(e.id, e.title) &&
  isDate(e.dateISO) &&
  areOptionalTexts(e.notes, e.byUid) &&
  ids.has(e.paidByMemberId) &&
  Array.isArray(e.shares) &&
  e.shares.every((s) => isCents(s?.amountCents) && ids.has(s.memberId));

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
    // O e-mail era só anotação: quem estava lá não ganha acesso sem o dono escolher.
    const members = (data.members as GroupMember[]).map((m) => ({ ...m, contact: undefined }));
    return { ...base, status: "open", members, expenses: data.expenses ?? [], payments: data.payments ?? [] };
  }

  const group = data as GroupDoc;
  const myKey = [viewer.uid, ...viewer.contacts].find((key) => key in group.memberIdByKey) ?? "";
  const myId = group.memberIdByKey[myKey];
  const pending = group.pendingByKey ?? {};
  // Dois contatos no mesmo participante: o Pix de um apareceria como se fosse do outro.
  if (Object.entries(group.memberIdByKey).some(([key, id]) => id === myId && key !== myKey)) throw new Error("Participante repetido.");
  const contacts = new Map(Object.entries(group.memberIdByKey).filter(([key]) => key !== group.ownerUid).map(([key, id]) => [id, key]));
  const ownerMemberId = group.memberIdByKey[group.ownerUid];
  const members = group.members.filter(isUsableMember);
  const ids = new Set(members.map((m) => m.id));
  // O dono sempre vê o que criou, mesmo um grupo antigo sem ele na lista.
  if (group.ownerUid !== viewer.uid && !ids.has(myId ?? "")) throw new Error("Grupo sem a pessoa que está olhando.");
  return {
    ...base,
    ownerMemberId,
    ...(myKey in pending && { isInvite: true }),
    ...(group.invite?.expiresAt instanceof Timestamp && {
      invite: { id: group.invite.id, expiresAtISO: group.invite.expiresAt.toDate().toISOString() },
    }),
    status: group.status,
    plan: group.plan && Object.fromEntries(Object.entries(group.plan).filter(([, t]) => isUsableTransfer(t, ids))),
    members: members.map((m): GroupMember => {
      const saved = group.profiles[m.id];
      const profile = areOptionalTexts(saved?.shareName, saved?.pixKey, saved?.extraContact) ? saved : undefined;
      const isMe = m.id === myId;
      const contact = isMe && myKey !== viewer.uid ? myKey : contacts.get(m.id);
      const isPending = contact !== undefined && contact in pending;
      const shareName = profile?.shareName ?? (isMe ? m.name : undefined);
      return {
        id: m.id,
        name: isMe ? "Você" : (shareName ?? m.name),
        shareName,
        // O que a própria pessoa informou vence. O que o dono anotou por quem já entrou aparece com aviso: podia ser a chave dele.
        pixKey: profile?.pixKey ?? (isMe ? undefined : m.pixKey),
        ...(!isMe && profile?.pixKey === undefined && m.pixKey && contact !== undefined && !isPending && { isPixNoted: true }),
        ...(isMe && profile?.pixKey === undefined && m.pixKey && { notedPix: m.pixKey }),
        extraContact: profile?.extraContact ?? m.extraContact,
        contact,
        ...(isPending && { isPending }),
        hasAccess: (contact !== undefined && !isPending) || m.id === ownerMemberId,
        ...(isMe && { isCurrentUser: true }),
      };
    }),
    expenses: Object.values(group.expenseById).filter((e) => isUsableExpense(e, ids)),
    payments: Object.values(group.paymentById).filter((p) => isUsablePayment(p, ids)),
  };
}

/** Um grupo ilegível some da lista; os outros continuam. */
function readGroup(data: DocumentData, viewer: Viewer): SplitGroup[] {
  try {
    return [fromGroupDoc(data, viewer)];
  } catch (err) {
    console.error("Grupo ilegível ignorado:", err);
    return [];
  }
}

const ownGroups = (db: Firestore, uid: string) => query(collection(db, "groups"), where("memberUids", "array-contains", uid));
const sharedGroups = (db: Firestore, contact: string) =>
  query(collection(db, "groups"), where("memberEmails", "array-contains", contact));
const newestFirst = (a: SplitGroup, b: SplitGroup) => b.createdAtISO.localeCompare(a.createdAtISO) || a.id.localeCompare(b.id);

/**
 * Acompanha os grupos da pessoa e os que dividem com ela. `onGroups` só é chamado quando todas as buscas
 * responderam, para a tela não mostrar metade. Convite ainda não aceito vem junto, com `isInvite`.
 */
export function watchGroups(
  db: Firestore,
  viewer: Viewer,
  ownerName: string,
  /** `isFresh`: o servidor já respondeu; antes disso, a cópia do aparelho pode estar velha. */
  onGroups: (groups: SplitGroup[], isFresh: boolean) => void,
  /** Sem os grupos dos outros, o resto segue: `isShared` diz qual busca falhou. */
  onError: (error: Error, isShared: boolean) => void
): () => void {
  const sources = [ownGroups(db, viewer.uid), ...viewer.contacts.map((contact) => sharedGroups(db, contact))];
  const results: (SplitGroup[] | undefined)[] = sources.map(() => undefined);
  const fresh = sources.map(() => false);
  const converting = new Set<string>();

  const emit = () => {
    if (results.some((r) => r === undefined)) return;
    onGroups([...new Map(results.flatMap((r) => r ?? []).map((g) => [g.id, g])).values()].sort(newestFirst), fresh.every(Boolean));
  };

  const stops = sources.map((source, i) =>
    onSnapshot(
      source,
      { includeMetadataChanges: true },
      (snap) => {
        fresh[i] = !snap.metadata.fromCache;
        results[i] = snap.docs.flatMap((d) => readGroup(d.data(), viewer));
        emit();
        if (snap.metadata.fromCache) return;
        for (const d of snap.docs) {
          if (d.data().memberIdByKey || converting.has(d.id)) continue;
          converting.add(d.id);
          const [legacy] = readGroup(d.data(), viewer);
          if (legacy) setDoc(d.ref, toGroupDoc(legacy, viewer.uid, ownerName)).catch((err) =>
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

export async function deleteGroupFirestore(db: Firestore, groupId: string, inviteId?: string) {
  if (inviteId) await deleteDoc(inviteRef(db, inviteId));
  await deleteDoc(groupRef(db, groupId));
}

const change = (id: string, byUid: string) => ({ id, byUid });

/**
 * `null` apaga. Muda só este gasto: o que outra pessoa lançar ao mesmo tempo continua lá.
 * A saída de quem pagou vai junto: separadas, outro aparelho veria uma sem a outra.
 */
export async function setGroupExpenseFirestore(
  db: Firestore, uid: string, groupId: string, expenseId: string, expense: GroupExpense | null, own?: Transaction
) {
  const batch = writeBatch(db);
  batch.update(
    groupRef(db, groupId),
    new FieldPath("expenseById", expenseId), expense ? { ...expense, byUid: uid } : deleteField(),
    "lastChange", change(expenseId, uid)
  );
  if (own) {
    const ownRef = doc(db, "users", uid, "transactions", own.id);
    if (expense) batch.set(ownRef, own);
    else batch.delete(ownRef);
  }
  await batch.commit();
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
  const invited = members.flatMap(({ id, contact }) => (contact ? [{ id, contact }] : []));
  const access = invited.flatMap(({ id, contact }) => [
    new FieldPath("memberIdByKey", contact), id, new FieldPath("pendingByKey", contact), id,
  ]);
  await updateDoc(
    groupRef(db, groupId),
    "members", arrayUnion(...members.map(({ id, name, pixKey, extraContact }) => ({ id, name, ...(pixKey && { pixKey }), ...(extraContact && { extraContact }) }))),
    ...(invited.length > 0 ? ["memberEmails", arrayUnion(...invited.map((m) => m.contact)), ...access] : [])
  );
}

/** O que o dono anota de alguém do grupo. Lê antes de gravar: alguém pode estar entrando pelo link agora. */
export async function updateGroupMemberFirestore(
  db: Firestore, groupId: string, memberId: string, person: MemberNotes
) {
  const ref = groupRef(db, groupId);
  await runTransaction(db, async (tx) => {
    const members = (await tx.get(ref)).data()?.members as GroupDoc["members"];
    tx.update(ref, { members: members.map((m) => (m.id === memberId ? { id: m.id, ...person } : m)) });
  });
}

/** Troca, chama ou tira (`next` nulo) um participante. Quem sai leva o nome e o Pix, e o link do grupo deixa de valer. */
export async function setMemberAccessFirestore(
  db: Firestore, groupId: string, memberId: string, previous: string | null, next: string | null
) {
  const ref = groupRef(db, groupId);
  // As duas gravações entram na fila em ordem.
  await Promise.all([
    previous && removeContact(db, groupId, memberId, previous, ["invite", deleteField()]),
    next &&
      updateDoc(
        ref, "memberEmails", arrayUnion(next),
        new FieldPath("memberIdByKey", next), memberId, new FieldPath("pendingByKey", next), memberId
      ),
  ]);
}

export async function acceptInviteFirestore(db: Firestore, groupId: string, contact: string) {
  await updateDoc(groupRef(db, groupId), new FieldPath("pendingByKey", contact), deleteField());
}

/** Liga um link novo ao grupo, ou atualiza a lista de nomes do que já vale. */
export async function saveInviteFirestore(
  db: Firestore, uid: string, group: SplitGroup, invite: { id: string; expiresAtISO: string }, inviterName: string
) {
  const batch = writeBatch(db);
  const expiresAt = Timestamp.fromDate(new Date(invite.expiresAtISO));
  const free = group.members.filter((m) => !m.isCurrentUser && !m.contact && m.id !== group.ownerMemberId);
  batch.update(groupRef(db, group.id), { invite: { id: invite.id, expiresAt } });
  batch.set(inviteRef(db, invite.id), {
    groupId: group.id,
    ownerUid: uid,
    groupName: group.name,
    inviterName,
    people: Object.fromEntries(free.map((m) => [m.id, m.name])),
    expiresAt,
  });
  if (group.invite && group.invite.id !== invite.id) batch.delete(inviteRef(db, group.invite.id));
  await batch.commit();
}

export interface GroupInvite {
  id: string;
  groupId: string;
  groupName: string;
  inviterName: string;
  /** Quem o dono já pôs no grupo e ainda não entrou. */
  people: { id: string; name: string }[];
}

/** `null` = link vencido, trocado ou que nunca existiu. Falta de internet dá erro. */
export async function readInviteFirestore(db: Firestore, id: string): Promise<GroupInvite | null> {
  if (!/^[a-f0-9]{32}$/.test(id)) return null;
  try {
    const data = (await getDocFromServer(inviteRef(db, id))).data();
    if (!data) return null;
    const people = Object.entries(data.people as Record<string, unknown>).flatMap(([personId, name]) =>
      typeof name === "string" ? [{ id: personId, name }] : []
    );
    return { id, groupId: data.groupId, groupName: data.groupName, inviterName: data.inviterName, people };
  } catch (err) {
    if ((err as { code?: string })?.code === "permission-denied") return null;
    throw err;
  }
}

/** Entra pelo link: assumindo um nome da lista ou como pessoa nova. */
export async function joinGroupFirestore(
  db: Firestore, viewer: Viewer, invite: GroupInvite, who: { memberId: string } | { name: string }
) {
  const [contact] = viewer.contacts;
  const memberId = "memberId" in who ? who.memberId : `mem_${viewer.uid}`;
  const proof = doc(db, "groupInvites", invite.id, "joins", viewer.uid);
  const batch = writeBatch(db);
  batch.set(proof, {});
  batch.update(
    groupRef(db, invite.groupId),
    "memberEmails", arrayUnion(contact),
    new FieldPath("memberIdByKey", contact), memberId,
    ...("name" in who ? ["members", arrayUnion({ id: memberId, name: who.name })] : [])
  );
  await batch.commit();
  await deleteDoc(proof).catch((err) => console.error("Erro ao apagar a prova do convite:", err));
}

/** Tira do grupo o contato, o nome e o Pix que a pessoa informou. Serve também para recusar um convite. */
export const leaveGroupFirestore = (db: Firestore, groupId: string, memberId: string, contact: string) =>
  removeContact(db, groupId, memberId, contact);

// `async` porque o SDK lança campo inválido na hora, sem promessa.
async function removeContact(db: Firestore, groupId: string, memberId: string, contact: string, extra: unknown[] = []) {
  const leave = async (...profile: unknown[]) =>
    updateDoc(
      groupRef(db, groupId),
      "memberEmails", arrayRemove(contact),
      new FieldPath("memberIdByKey", contact), deleteField(),
      new FieldPath("pendingByKey", contact), deleteField(),
      ...extra,
      ...profile
    );
  // Grupo malfeito por outra conta pode ter um participante que o Firestore não aceita como campo ("__x__", vazio).
  // Nesse caso não existe nome nem Pix guardado, e isso não pode impedir a saída nem a exclusão da conta.
  if (!memberId || typeof memberId !== "string") return leave();
  await leave(new FieldPath("profiles", memberId), deleteField()).catch((err) => {
    if (err?.code !== "invalid-argument") throw err;
    return leave();
  });
}

export async function setGroupProfileFirestore(
  db: Firestore, groupId: string, memberId: string, profile: MemberProfile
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
    const members = group.members.map((m) => ({ ...m, contact: undefined }));
    await createGroupFirestore(db, uid, ownerName, { ...group, id, members });
  }
}

/** Na exclusão da conta: apaga os grupos da pessoa e sai dos grupos dos outros. */
export async function removeFromAllGroups(db: Firestore, viewer: Viewer) {
  for (const d of (await getDocsFromServer(ownGroups(db, viewer.uid))).docs) {
    await deleteGroupFirestore(db, d.id, (d.data() as GroupDoc).invite?.id);
  }
  for (const contact of viewer.contacts) {
    for (const d of (await getDocsFromServer(sharedGroups(db, contact))).docs) {
      await leaveGroupFirestore(db, d.id, (d.data() as GroupDoc).memberIdByKey[contact], contact);
    }
  }
}
