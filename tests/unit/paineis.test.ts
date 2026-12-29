import { expect, it } from "vitest";
import { comparePace, computeFixedVariable, computePeopleBalances, computeSpendingPace } from "@/lib/finance/dashboards";
import { splitEquallyCents } from "@/lib/finance/splitwise";
import type { SplitGroup, Transaction } from "@/types/finance";

let seq = 0;
const tx = (dateISO: string, amountCents: number, extra: Partial<Transaction> = {}): Transaction => ({
  id: `t${++seq}`, type: "expense", nature: "variable", title: "x", amountCents, dateISO,
  competenceMonth: dateISO.slice(0, 7), status: "paid", categoryId: "cat_diarias", createdAtISO: "", ...extra,
});

it("ritmo acumula por dia, para em hoje e não conta entrada", () => {
  const pace = computeSpendingPace(
    [tx("2027-03-01", 100), tx("2027-03-03", 50), tx("2027-03-20", 900), tx("2027-03-02", 7, { type: "income" }), tx("2027-02-28", 30)],
    "2027-03", "2027-03-04"
  );
  expect(pace.slice(0, 5).map((p) => p.currentCents)).toEqual([100, 100, 150, 150, null]);
  // Fevereiro acaba no 28: depois disso não há linha.
  expect(pace.slice(26, 29).map((p) => p.previousCents)).toEqual([0, 30, null]);
});

it("fixas e variáveis: seis meses, virando o ano", () => {
  const serie = computeFixedVariable([tx("2026-12-10", 40, { nature: "fixed" }), tx("2027-02-01", 5)], "2027-02");
  expect(serie.map((p) => p.monthKey)).toEqual(["2026-09", "2026-10", "2026-11", "2026-12", "2027-01", "2027-02"]);
  expect([serie[3].fixedCents, serie[5].variableCents]).toEqual([40, 5]);
});

it("contas abertas: só as que envolvem você, com o sinal certo", () => {
  const grupo = (id: string, pagador: string): SplitGroup => ({
    id, name: id, createdAtISO: "", status: "open",
    members: [{ id: "eu", name: "Você", isCurrentUser: true }, { id: "ana", name: "Ana" }, { id: "bia", name: "Bia" }],
    expenses: [{ id: "g", title: "x", amountCents: 300, dateISO: "2027-01-01", paidByMemberId: pagador, splitMode: "equal", shares: splitEquallyCents(300, ["eu", "ana", "bia"]) }],
  });
  expect(computePeopleBalances([grupo("praia", "eu"), grupo("casa", "ana")]).map((p) => [p.groupName, p.name, p.netCents])).toEqual([
    ["praia", "Ana", 100], ["praia", "Bia", 100], ["casa", "Ana", -100],
  ]);
});

it("mês contra o anterior: mesmo dia, e dia 31 contra mês de 30", () => {
  const lista = [tx("2027-04-02", 100), tx("2027-04-30", 400), tx("2027-05-02", 80), tx("2027-05-31", 700)];
  expect(comparePace(computeSpendingPace(lista, "2027-05", "2027-05-10"))).toEqual({ currentCents: 80, diffCents: -20 });
  expect(comparePace(computeSpendingPace(lista, "2027-05", "2027-06-10"))).toEqual({ currentCents: 780, diffCents: 280 });
  expect(comparePace(computeSpendingPace(lista, "2027-04", "2027-06-10")).diffCents).toBeNull();
});
