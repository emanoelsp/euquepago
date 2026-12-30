import { describe, expect, it } from "vitest";
import { dueSoon, monthBills } from "@/lib/finance/bills";
import { buildCardPurchase, invoiceDueISO } from "@/lib/finance/card";
import type { Transaction } from "@/types/finance";

const cartao = { id: "c1", name: "Roxo", closingDay: 25, dueDay: 5, createdAtISO: "" };
const compra = (extra: object = {}) =>
  buildCardPurchase({ card: cartao, title: "TV", amountCents: 100_00, categoryId: "cat_outros", purchaseDateISO: "2026-12-10", installments: 1, ...extra });
const conta = (id: string, dateISO: string, extra: Partial<Transaction> = {}): Transaction => ({
  id, type: "expense", nature: "fixed", title: id, amountCents: 1000, dateISO, competenceMonth: dateISO.slice(0, 7),
  status: "pending", categoryId: "cat_moradia", createdAtISO: "", ...extra,
});

describe("em que fatura a compra cai", () => {
  it.each([
    ["antes de fechar, vence no mês seguinte", cartao, "2026-12-24", "2027-01-05"],
    ["no dia do fechamento, vai pra próxima", cartao, "2026-12-25", "2027-02-05"],
    ["fecha e vence no mesmo mês", { closingDay: 3, dueDay: 10 }, "2026-12-02", "2026-12-10"],
    ["já fechou este mês", { closingDay: 3, dueDay: 10 }, "2026-12-30", "2027-01-10"],
    ["fecha dia 31 em fevereiro", { closingDay: 31, dueDay: 10 }, "2027-02-28", "2027-04-10"],
    ["vence dia 31 em mês curto", { closingDay: 20, dueDay: 31 }, "2027-02-10", "2027-02-28"],
  ])("%s", (_caso, card, dia, vence) => expect(invoiceDueISO(card, dia)).toBe(vence));
});

it("parcela: uma saída por fatura, virando o ano, e nenhum centavo some", () => {
  const parcelas = compra({ installments: 3 });
  expect(parcelas.map((t) => [t.dateISO, t.amountCents, t.installmentIndex])).toEqual([
    ["2027-01-05", 3334, 1], ["2027-02-05", 3333, 2], ["2027-03-05", 3333, 3],
  ]);
  expect(new Set(parcelas.map((t) => t.recurrenceId)).size).toBe(1);
  expect(compra()[0].recurrenceId).toBeUndefined();
});

it("a fatura vira uma conta só; paga em parte, mostra o que falta", () => {
  const compras = [...compra(), ...compra({ amountCents: 50_00 })];
  const [fatura, luz] = monthBills([...compras, conta("luz", "2027-01-09")], [cartao], "2027-01", "2026-12-30");
  expect([fatura.title, fatura.amountCents, fatura.transactions.length]).toEqual(["Fatura Roxo", 150_00, 2]);
  expect(luz.title).toBe("luz");
  const parte = monthBills([{ ...compras[0], status: "paid" }, compras[1]], [cartao], "2027-01", "2026-12-30");
  expect([parte[0].status, parte[0].amountCents]).toEqual(["pending", 50_00]);
  const paga = monthBills(compras.map((t) => ({ ...t, status: "paid" as const })), [], "2027-01", "2026-12-30");
  expect([paga[0].status, paga[0].amountCents, paga[0].title]).toEqual(["paid", 150_00, "Fatura do cartão"]);
});

it("pagar agora: atrasada e a que vence logo depois da virada do mês, sem a paga nem a distante", () => {
  const contas = [
    conta("aluguel", "2027-01-05"), conta("atrasada", "2026-11-10"), conta("longe", "2027-01-07"),
    conta("paga", "2026-12-30", { status: "paid" }), conta("salario", "2026-12-30", { type: "income" }),
  ];
  expect(dueSoon(contas, [], "2026-12-30").map((b) => b.id)).toEqual(["atrasada", "aluguel"]);
});
