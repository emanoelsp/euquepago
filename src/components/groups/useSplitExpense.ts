import { useFinance } from "@/context/FinanceContext";
import { formatBRL } from "@/lib/utils";
import type { GroupExpense, SplitGroup, Transaction } from "@/types/finance";

/** Grava o gasto no grupo e avisa, com desfazer. `own` vale para a saída de quem pagou, se for a própria pessoa. */
export function useSplitExpense() {
  const { addGroupExpense, removeGroupExpense, notify } = useFinance();

  return (group: SplitGroup, expense: GroupExpense, own?: Pick<Transaction, "categoryId" | "notes">) => {
    addGroupExpense(group, expense, own);
    const isMine = group.members.some((m) => m.isCurrentUser && m.id === expense.paidByMemberId);
    notify({
      tone: "success",
      text: `${expense.title}, ${formatBRL(expense.amountCents)}, em ${group.name}${isMine ? " e nas suas saídas" : ""}.`,
      action: { label: "Desfazer", run: () => removeGroupExpense(group.id, expense.id) },
    });
  };
}
