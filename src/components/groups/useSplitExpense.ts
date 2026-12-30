import { useFinance } from "@/context/FinanceContext";
import { formatBRL } from "@/lib/utils";
import type { GroupExpense, SplitGroup } from "@/types/finance";

/** Grava o gasto no grupo e avisa, com desfazer. Com categoria, a parte da pessoa entra nas saídas dela. */
export function useSplitExpense() {
  const { addGroupExpense, removeGroupExpense, notify } = useFinance();

  return (group: SplitGroup, expense: GroupExpense, ownCategoryId?: string) => {
    const me = group.members.find((m) => m.isCurrentUser);
    const myShareCents = expense.shares.find((s) => s.memberId === me?.id)?.amountCents ?? 0;
    const includesMyShare = ownCategoryId !== undefined && myShareCents > 0;
    addGroupExpense(group, expense, includesMyShare ? { categoryId: ownCategoryId } : undefined);
    notify({
      tone: "success",
      text: `${expense.title}, ${formatBRL(expense.amountCents)}, em ${group.name}.${
        includesMyShare ? ` Sua parte, ${formatBRL(myShareCents)}, entrou nas suas saídas.` : ""
      }`,
      action: { label: "Desfazer", run: () => removeGroupExpense(group.id, expense.id) },
    });
  };
}
