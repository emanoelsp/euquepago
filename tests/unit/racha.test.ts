import { expect, it } from "vitest";
import { equalExpensePaidByMe, groupActivity, membersFromNames, ownShareId, splitEquallyCents, unlaunchedShareCents } from "@/lib/finance/splitwise";
import type { GroupExpense, SplitGroup, Transaction } from "@/types/finance";

const gasto = (id: string, cents: number): GroupExpense => ({
  id, title: id, amountCents: cents, dateISO: "2027-01-10", paidByMemberId: "eu", splitMode: "equal",
  shares: splitEquallyCents(cents, ["eu", "ana"]),
});
const grupo = (expenses: GroupExpense[]): SplitGroup => ({
  id: "g", name: "Praia", createdAtISO: "", status: "open", expenses,
  members: [{ id: "eu", name: "Você", isCurrentUser: true }, { id: "ana", name: "Ana" }],
});
const saida = (id: string, amountCents: number, groupId: string): Transaction => ({
  id, type: "expense", nature: "variable", title: "x", amountCents, dateISO: "2027-01-10", competenceMonth: "2027-01",
  status: "paid", categoryId: "cat_outros", createdAtISO: "", groupExpenseRef: { groupId, groupName: "x" },
});

it("parte que já entrou pela nota não é lançada de novo", () => {
  const g = grupo([gasto("mercado", 10000), gasto("hotel", 30000)]);
  expect(unlaunchedShareCents(g, [])).toBe(20000);
  expect(unlaunchedShareCents(g, [saida(ownShareId("mercado"), 5000, "g"), saida("outra", 9000, "casa")])).toBe(15000);
  expect(unlaunchedShareCents(g, [saida("tudo", 20000, "g")])).toBe(0);
  // Gasto novo depois de lançar tudo: falta só a parte dele.
  expect(unlaunchedShareCents(grupo([...g.expenses, gasto("gasolina", 8000)]), [saida("tudo", 20000, "g")])).toBe(4000);
});

it("racha rápido: você paga tudo, divide por igual e nenhum centavo some", () => {
  const conta = { id: "pizza", title: "Pizza", amountCents: 1001, dateISO: "2027-01-10" };
  expect(equalExpensePaidByMe(grupo([]), conta)).toEqual({
    ...conta, paidByMemberId: "eu", splitMode: "equal",
    shares: [{ memberId: "eu", amountCents: 501 }, { memberId: "ana", amountCents: 500 }],
  });
  const sozinho = { ...grupo([]), members: grupo([]).members.slice(0, 1) };
  expect(equalExpensePaidByMe(sozinho, conta)).toBeNull();
});

it("nomes separados por vírgula, sem vazio nem repetido", () => {
  expect(membersFromNames(" Ana, bia,, ANA ,").map((m) => m.name)).toEqual(["Ana", "bia"]);
});

it("atividade do grupo: por mês, do mais novo, com o efeito para você", () => {
  const g = grupo([
    { ...gasto("jan", 10000), dateISO: "2027-01-05" },
    { ...gasto("fev", 6000), dateISO: "2027-02-10", paidByMemberId: "ana" },
    { ...gasto("fora", 4000), dateISO: "2027-02-01", paidByMemberId: "ana", shares: splitEquallyCents(4000, ["ana"]) },
  ]);
  g.payments = [{ id: "pix", fromMemberId: "ana", toMemberId: "eu", amountCents: 500, dateISO: "2027-02-20" }];
  const meses = groupActivity(g);
  expect(meses.map((m) => [m.monthKey, m.items.map((i) => i.id)])).toEqual([
    ["2027-02", ["pix", "fev", "fora"]],
    ["2027-01", ["jan"]],
  ]);
  expect(meses.flatMap((m) => m.items).map((i) => i.kind === "expense" && i.myEffectCents)).toEqual([false, -3000, 0, 5000]);
});
