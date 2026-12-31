import type { RefObject } from "react";
import type { User } from "firebase/auth";
import type { Firestore } from "firebase/firestore";
import type { Notice } from "@/context/FinanceContext";
import { buildPlan } from "@/lib/finance/settlement";
import { expenseTransaction, groupTransactionId } from "@/lib/finance/groupLedger";
import {
  acceptInviteFirestore, addGroupMembersFirestore, createGroupFirestore, deleteGroupFirestore, leaveGroupFirestore,
  saveInviteFirestore, setGroupExpenseFirestore, setGroupPaymentFirestore, setGroupPlanFirestore, setGroupProfileFirestore,
  setMemberAccessFirestore, updateGroupMemberFirestore, type MemberNotes, type MemberProfile,
} from "@/lib/storage/groupStore";
import type { FinanceStateSnapshot } from "@/lib/storage/repository";
import { generateId } from "@/lib/utils";
import type { GroupExpense, GroupMember, GroupPayment, SplitGroup, Transaction } from "@/types/finance";

interface Deps {
  dataRef: RefObject<FinanceStateSnapshot>;
  userRef: RefObject<User | null>;
  apply: (patch: Partial<FinanceStateSnapshot>) => void;
  sync: (write: (db: Firestore, uid: string) => Promise<void>) => void;
  notify: (notice: Omit<Notice, "id">) => void;
}

const DAY_MS = 86_400_000;
const INVITE_DAYS = 7;

/** 128 bits aleatórios: o link é a chave de entrada, não pode ser adivinhado. */
const newInviteId = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, "0")).join("");

/** Nome da pessoa para os outros participantes; nela mesma aparece "Você". */
export const accountName = (user: User | null) => user?.displayName || user?.email?.split("@")[0] || "Quem criou";

/** A anotação do dono na tela: o que a própria pessoa já informou continua valendo. */
function noted(member: GroupMember, person: MemberNotes): GroupMember {
  const ownPix = member.hasAccess && !member.isPixNoted ? member.pixKey : undefined;
  return { ...member, ...person, pixKey: ownPix ?? person.pixKey, isPixNoted: Boolean(member.hasAccess && !ownPix && person.pixKey) };
}

/** Cada ação muda a tela na hora e grava na nuvem só o pedaço que mudou. */
export function useGroupActions({ dataRef, userRef, apply, sync, notify }: Deps) {
  const find = (groupId: string) => dataRef.current.groups.find((g) => g.id === groupId);
  const patch = (groupId: string, edit: (group: SplitGroup) => SplitGroup) =>
    apply({ groups: dataRef.current.groups.map((g) => (g.id === groupId ? edit(g) : g)) });

  const createGroup = (group: SplitGroup) => {
    const ownerUid = userRef.current?.uid;
    const members = group.members.map((m) => ({
      ...m,
      hasAccess: ownerUid ? Boolean(m.isCurrentUser) : undefined,
      isPending: ownerUid && m.contact ? true : undefined,
    }));
    apply({ groups: [{ ...group, ownerUid, members }, ...dataRef.current.groups] });
    sync((db, uid) => createGroupFirestore(db, uid, accountName(userRef.current), group));
  };

  const removeGroup = (groupId: string) => {
    const inviteId = find(groupId)?.invite?.id;
    apply({ groups: dataRef.current.groups.filter((g) => g.id !== groupId) });
    sync((db) => deleteGroupFirestore(db, groupId, inviteId));
  };

  const leaveGroup = (groupId: string) => {
    const me = find(groupId)?.members.find((m) => m.isCurrentUser);
    if (!me?.contact) return;
    const { id, contact } = me;
    apply({ groups: dataRef.current.groups.filter((g) => g.id !== groupId) });
    sync((db) => leaveGroupFirestore(db, groupId, id, contact));
  };

  /** O grupo passa de convite para a lista pela própria escuta do Firestore, que reage na hora. */
  const answerInvite = (invite: SplitGroup, accepts: boolean) => {
    const me = invite.members.find((m) => m.isCurrentUser);
    if (!me?.contact) return;
    const { id, contact } = me;
    sync((db) => (accepts ? acceptInviteFirestore(db, invite.id, contact) : leaveGroupFirestore(db, invite.id, id, contact)));
  };

  /** Devolve o endereço para mandar a quem vai entrar. O mesmo link vale até faltar um dia para vencer. */
  const createInviteLink = (groupId: string): string | null => {
    const group = find(groupId);
    if (!group || !userRef.current) return null;
    const isFresh = group.invite && Date.parse(group.invite.expiresAtISO) - Date.now() > DAY_MS;
    const invite = isFresh
      ? group.invite!
      : { id: newInviteId(), expiresAtISO: new Date(Date.now() + INVITE_DAYS * DAY_MS).toISOString() };
    const name = group.members.find((m) => m.isCurrentUser)?.shareName || accountName(userRef.current);
    sync((db, uid) => saveInviteFirestore(db, uid, group, invite, name));
    patch(groupId, (g) => ({ ...g, invite }));
    // Depois do #, o código não vai para o servidor nem fica nos registros dele.
    return `${window.location.origin}/convite#${invite.id}`;
  };

  const addGroupMembers = (groupId: string, members: GroupMember[]) => {
    patch(groupId, (g) => ({ ...g, members: [...g.members, ...members.map((m) => ({ ...m, isPending: Boolean(m.contact) }))] }));
    sync((db) => addGroupMembersFirestore(db, groupId, members));
  };

  /** `contact` já normalizado; `null` tira o acesso. */
  const setMemberAccess = (groupId: string, memberId: string, contact: string | null) => {
    const previous = find(groupId)?.members.find((m) => m.id === memberId)?.contact ?? null;
    if (previous === contact) return;
    patch(groupId, (g) => ({
      ...g,
      invite: previous ? undefined : g.invite,
      members: g.members.map((m) =>
        m.id === memberId ? { ...m, contact: contact ?? undefined, isPending: contact !== null, hasAccess: false } : m
      ),
    }));
    sync((db) => setMemberAccessFirestore(db, groupId, memberId, previous, contact));
  };

  /** O que o dono anota de alguém. O que a pessoa disser de si, no app dela, vence. */
  const updateGroupMember = (groupId: string, memberId: string, person: MemberNotes) => {
    patch(groupId, (g) => ({ ...g, members: g.members.map((m) => (m.id === memberId ? noted(m, person) : m)) }));
    sync((db) => updateGroupMemberFirestore(db, groupId, memberId, person));
  };

  const saveMyGroupProfile = (groupId: string, change: MemberProfile) => {
    const me = find(groupId)?.members.find((m) => m.isCurrentUser);
    if (!me) return;
    // A gravação troca o perfil inteiro: o que não mudou vai junto.
    const profile = { shareName: me.shareName, pixKey: me.pixKey, extraContact: me.extraContact, ...change };
    patch(groupId, (g) => ({ ...g, members: g.members.map((m) => (m.id === me.id ? { ...m, ...profile, notedPix: profile.pixKey === undefined ? m.notedPix : undefined } : m)) }));
    sync((db) => setGroupProfileFirestore(db, groupId, me.id, profile));
  };

  const closeGroup = (groupId: string) => {
    const group = find(groupId);
    if (!group) return;
    const plan = buildPlan(group, () => generateId("plan"));
    patch(groupId, (g) => ({ ...g, status: "settled", plan }));
    sync((db) => setGroupPlanFirestore(db, groupId, plan));
  };

  const reopenGroup = (groupId: string) => {
    patch(groupId, (g) => ({ ...g, status: "open", plan: undefined }));
    sync((db) => setGroupPlanFirestore(db, groupId, null));
  };

  const saveGroupPayment = (groupId: string, payment: GroupPayment) => {
    const saved: GroupPayment = { status: "paid", via: "manual", ...payment, byUid: userRef.current?.uid };
    patch(groupId, (g) => ({ ...g, payments: [saved, ...(g.payments ?? []).filter((p) => p.id !== saved.id)] }));
    sync((db, uid) => setGroupPaymentFirestore(db, uid, groupId, saved.id, saved));
  };

  const removeGroupPayment = (groupId: string, paymentId: string) => {
    patch(groupId, (g) => ({ ...g, payments: g.payments?.filter((p) => p.id !== paymentId) }));
    sync((db, uid) => setGroupPaymentFirestore(db, uid, groupId, paymentId, null));
  };

  const putExpense = (groupId: string, expense: GroupExpense, own?: Transaction) => {
    patch(groupId, (g) => ({ ...g, expenses: [{ ...expense, byUid: userRef.current?.uid }, ...g.expenses] }));
    if (own) apply({ transactions: [own, ...dataRef.current.transactions.filter((t) => t.id !== own.id)] });
    sync((db, uid) => setGroupExpenseFirestore(db, uid, groupId, expense.id, expense, own));
  };

  /** Lança o gasto no grupo. Se foi a própria pessoa que pagou, o valor inteiro entra nas saídas dela. */
  const addGroupExpense = (group: SplitGroup, expense: GroupExpense, own?: Pick<Transaction, "categoryId" | "notes">) => {
    const isMine = group.members.some((m) => m.isCurrentUser && m.id === expense.paidByMemberId);
    putExpense(group.id, expense, isMine ? { ...expenseTransaction(group, expense, dataRef.current.categories), ...own } : undefined);
  };

  /** Tira o gasto do grupo e, junto, a saída que ele criou para quem pagou. */
  const removeGroupExpense = (groupId: string, expenseId: string) => {
    const expense = find(groupId)?.expenses.find((e) => e.id === expenseId);
    if (!expense) return;
    const own = dataRef.current.transactions.find(
      (t) => t.id === groupTransactionId(expenseId) && t.groupExpenseRef?.groupId === groupId
    );

    patch(groupId, (g) => ({ ...g, expenses: g.expenses.filter((e) => e.id !== expenseId) }));
    if (own) apply({ transactions: dataRef.current.transactions.filter((t) => t.id !== own.id) });
    sync((db, uid) => setGroupExpenseFirestore(db, uid, groupId, expenseId, null, own));

    notify({
      tone: "success",
      text: `"${expense.title}" saiu do grupo${own ? " e das suas saídas" : ""}.`,
      action: {
        label: "Desfazer",
        run: () => {
          if (find(groupId)) putExpense(groupId, expense, own);
        },
      },
    });
  };

  return {
    createGroup, removeGroup, leaveGroup, answerInvite, createInviteLink, addGroupMembers, updateGroupMember, setMemberAccess, saveMyGroupProfile, closeGroup, reopenGroup,
    saveGroupPayment, removeGroupPayment, addGroupExpense, removeGroupExpense,
  };
}
