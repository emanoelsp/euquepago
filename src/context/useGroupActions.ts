import type { RefObject } from "react";
import type { User } from "firebase/auth";
import type { Firestore } from "firebase/firestore";
import type { Notice } from "@/context/FinanceContext";
import { buildPlan } from "@/lib/finance/settlement";
import { ownShareId } from "@/lib/finance/splitwise";
import {
  addGroupMembersFirestore, createGroupFirestore, deleteGroupFirestore, leaveGroupFirestore, normalizeEmail,
  setGroupExpenseFirestore, setGroupPaymentFirestore, setGroupPlanFirestore, setGroupProfileFirestore,
  setMemberAccessFirestore,
} from "@/lib/storage/groupStore";
import { deleteTransactionsFirestore, upsertTransactionFirestore, type FinanceStateSnapshot } from "@/lib/storage/repository";
import { generateId } from "@/lib/utils";
import type { GroupExpense, GroupMember, GroupPayment, SplitGroup, Transaction } from "@/types/finance";

interface Deps {
  dataRef: RefObject<FinanceStateSnapshot>;
  userRef: RefObject<User | null>;
  apply: (patch: Partial<FinanceStateSnapshot>) => void;
  sync: (write: (db: Firestore, uid: string) => Promise<void>) => void;
  notify: (notice: Omit<Notice, "id">) => void;
}

/** Nome da pessoa para os outros participantes; nela mesma aparece "Você". */
export const accountName = (user: User | null) => user?.displayName || user?.email?.split("@")[0] || "Quem criou";

/** Cada ação muda a tela na hora e grava na nuvem só o pedaço que mudou. */
export function useGroupActions({ dataRef, userRef, apply, sync, notify }: Deps) {
  const find = (groupId: string) => dataRef.current.groups.find((g) => g.id === groupId);
  const patch = (groupId: string, edit: (group: SplitGroup) => SplitGroup) =>
    apply({ groups: dataRef.current.groups.map((g) => (g.id === groupId ? edit(g) : g)) });

  const createGroup = (group: SplitGroup) => {
    const ownerUid = userRef.current?.uid;
    const members = group.members.map((m) => ({ ...m, hasAccess: ownerUid ? Boolean(m.isCurrentUser || m.email) : undefined }));
    apply({ groups: [{ ...group, ownerUid, members }, ...dataRef.current.groups] });
    sync((db, uid) => createGroupFirestore(db, uid, accountName(userRef.current), group));
  };

  const removeGroup = (groupId: string) => {
    apply({ groups: dataRef.current.groups.filter((g) => g.id !== groupId) });
    sync((db) => deleteGroupFirestore(db, groupId));
  };

  const leaveGroup = (groupId: string) => {
    const me = find(groupId)?.members.find((m) => m.isCurrentUser);
    if (!me?.email) return;
    const { id, email } = me;
    apply({ groups: dataRef.current.groups.filter((g) => g.id !== groupId) });
    sync((db) => leaveGroupFirestore(db, groupId, id, email));
  };

  const addGroupMembers = (groupId: string, members: GroupMember[]) => {
    patch(groupId, (g) => ({ ...g, members: [...g.members, ...members.map((m) => ({ ...m, hasAccess: Boolean(m.email) }))] }));
    sync((db) => addGroupMembersFirestore(db, groupId, members));
  };

  const setMemberAccess = (groupId: string, memberId: string, email: string | null) => {
    const previous = find(groupId)?.members.find((m) => m.id === memberId)?.email ?? null;
    const next = email ? normalizeEmail(email) : null;
    if (previous === next) return;
    patch(groupId, (g) => ({
      ...g,
      members: g.members.map((m) => (m.id === memberId ? { ...m, email: next ?? undefined, hasAccess: next !== null } : m)),
    }));
    sync((db) => setMemberAccessFirestore(db, groupId, memberId, previous, next));
  };

  const saveMyGroupProfile = (groupId: string, profile: { shareName?: string; pixKey?: string }) => {
    const me = find(groupId)?.members.find((m) => m.isCurrentUser);
    if (!me) return;
    patch(groupId, (g) => ({ ...g, members: g.members.map((m) => (m.id === me.id ? { ...m, ...profile } : m)) }));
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

  const putExpense = (groupId: string, expense: GroupExpense) => {
    patch(groupId, (g) => ({ ...g, expenses: [{ ...expense, byUid: userRef.current?.uid }, ...g.expenses] }));
    sync((db, uid) => setGroupExpenseFirestore(db, uid, groupId, expense.id, expense));
  };

  const putTransaction = (tx: Transaction) => {
    apply({ transactions: [tx, ...dataRef.current.transactions] });
    sync((db, uid) => upsertTransactionFirestore(db, uid, tx));
  };

  /** Lança o gasto no grupo; com `ownShare`, a parte da própria pessoa entra também nas saídas dela. */
  const addGroupExpense = (
    group: SplitGroup,
    expense: GroupExpense,
    ownShare?: Pick<Transaction, "categoryId" | "notes">
  ) => {
    putExpense(group.id, expense);
    const me = group.members.find((m) => m.isCurrentUser);
    const share = expense.shares.find((s) => s.memberId === me?.id);
    if (!ownShare || !share) return;
    putTransaction({
      ...ownShare,
      id: ownShareId(expense.id),
      type: "expense",
      nature: "variable",
      title: expense.title,
      amountCents: share.amountCents,
      dateISO: expense.dateISO,
      competenceMonth: expense.dateISO.slice(0, 7),
      status: "paid",
      groupExpenseRef: { groupId: group.id, groupName: group.name },
      createdAtISO: new Date().toISOString(),
    });
  };

  /** Tira o gasto do grupo e, junto, a parte que ele tinha lançado nas saídas. */
  const removeGroupExpense = (groupId: string, expenseId: string) => {
    const expense = find(groupId)?.expenses.find((e) => e.id === expenseId);
    if (!expense) return;
    const ownShare = dataRef.current.transactions.find((t) => t.id === ownShareId(expenseId));

    patch(groupId, (g) => ({ ...g, expenses: g.expenses.filter((e) => e.id !== expenseId) }));
    sync((db, uid) => setGroupExpenseFirestore(db, uid, groupId, expenseId, null));
    if (ownShare) {
      apply({ transactions: dataRef.current.transactions.filter((t) => t.id !== ownShare.id) });
      sync((db, uid) => deleteTransactionsFirestore(db, uid, [ownShare.id], []));
    }

    notify({
      tone: "success",
      text: `"${expense.title}" saiu do grupo${ownShare ? " e das suas saídas" : ""}.`,
      action: {
        label: "Desfazer",
        run: () => {
          if (!find(groupId)) return;
          putExpense(groupId, expense);
          if (ownShare) putTransaction(ownShare);
        },
      },
    });
  };

  return {
    createGroup, removeGroup, leaveGroup, addGroupMembers, setMemberAccess, saveMyGroupProfile, closeGroup, reopenGroup,
    saveGroupPayment, removeGroupPayment, addGroupExpense, removeGroupExpense,
  };
}
