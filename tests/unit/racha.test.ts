import { expect, it } from "vitest";
import { expenseShares, groupActivity, sharesProblem, membersFromNames, ownShareId, splitEquallyCents, unlaunchedShareCents } from "@/lib/finance/splitwise";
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

it("partes iguais só entre quem divide, sem perder centavo; valor de cada um só com quem tem valor", () => {
  const { members } = grupo([]);
  const split = { mode: "equal" as const, excludedIds: [], exactTexts: { ana: "7,01", eu: "" } };
  expect(expenseShares(members, 1001, split)).toEqual([{ memberId: "eu", amountCents: 501 }, { memberId: "ana", amountCents: 500 }]);
  expect(expenseShares(members, 1001, { ...split, excludedIds: ["eu"] })).toEqual([{ memberId: "ana", amountCents: 1001 }]);
  expect(expenseShares(members, 1001, { ...split, excludedIds: ["eu", "ana"] })).toEqual([]);
  const exact = expenseShares(members, 1001, { ...split, mode: "exact" });
  expect(exact).toEqual([{ memberId: "ana", amountCents: 701 }]);
  expect(sharesProblem(exact, 1001)).toMatch(/^Faltam R\$\s3,00/);
  expect(sharesProblem(exact, 700)).toMatch(/passaram R\$\s0,01/);
  expect([sharesProblem(exact, 701), sharesProblem([], 701)]).toEqual([null, "Diga quem divide a conta."]);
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
