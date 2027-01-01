import { describe, expect, it } from "vitest";
import { computeByCategory, computeMonthMetrics, computePeriodMetrics } from "@/lib/finance/analytics";
import { categoryForReceipt, isValidDateISO, parseFieldBox, receiptProblems } from "@/lib/finance/receipt";
import { computeBudgets, computeInsights, dailyAllowance, listBills } from "@/lib/finance/insights";
import { addMonthsClampedISO, applyEdit, buildFixedSeries, extendContinuous } from "@/lib/finance/recurrence";
import { buildChargeMessage, buildGroupSummary, computeGroupSettlement, computeMyPosition, splitEquallyCents } from "@/lib/finance/splitwise";
import { DEFAULT_CATEGORIES } from "@/lib/storage/seed";
import type { GroupExpense, SplitGroup, Transaction } from "@/types/finance";

const luz = (repeatMonths: number | null, startDateISO = "2026-11-05", todayISO = "2026-11-10") =>
  buildFixedSeries({
    type: "expense", title: "Luz", amountCents: 20000, categoryId: "cat_moradia",
    startDateISO, repeatMonths, firstInstallmentStatus: "paid", todayISO,
  });

let seq = 0;
const gasto = (dateISO: string, amountCents: number, extra: Partial<Transaction> = {}): Transaction => ({
  id: `t${++seq}`, type: "expense", nature: "variable", title: "Gasto", amountCents, dateISO,
  competenceMonth: dateISO.slice(0, 7), status: "paid", categoryId: "cat_diarias", createdAtISO: "", ...extra,
});

describe("fixo com prazo", () => {
  it("dia 31 cai no último dia dos meses menores e vira o ano", () => {
    expect(addMonthsClampedISO("2027-01-31", 1)).toBe("2027-02-28");
    expect(addMonthsClampedISO("2027-01-31", 2)).toBe("2027-03-31");
    expect(addMonthsClampedISO("2026-12-15", 1)).toBe("2027-01-15");
  });

  it("gera uma parcela por mês, só a primeira paga", () => {
    expect(luz(3).transactions.map((t) => [t.dateISO, t.status, t.totalInstallments])).toEqual([
      ["2026-11-05", "paid", 3], ["2026-12-05", "pending", 3], ["2027-01-05", "pending", 3],
    ]);
  });

  it("não é estendido depois que acaba", () => {
    const { rule, transactions } = luz(3);
    expect(extendContinuous([rule], transactions, "2030-01-01").transactions).toEqual([]);
  });
});

describe("fixo de todos os meses", () => {
  it("fica lançado até dezembro do ano que vem", () => {
    const { transactions } = luz(null);
    expect(transactions).toHaveLength(14);
    expect(transactions.at(-1)?.dateISO).toBe("2027-12-05");
  });

  it("avança quando o ano vira, sem repetir mês", () => {
    const { rule, transactions } = luz(null, "2026-10-31", "2026-11-10");
    const extra = extendContinuous([rule], transactions, "2027-01-02");
    expect(extra.transactions.map((t) => t.dateISO).slice(0, 2)).toEqual(["2028-01-31", "2028-02-29"]);
    expect(extra.transactions).toHaveLength(12);
    const todos = [...transactions, ...extra.transactions];
    expect(new Set(todos.map((t) => t.competenceMonth)).size).toBe(todos.length);
    expect(extendContinuous(extra.rules, todos, "2027-06-01").transactions).toEqual([]);
  });

  it("não recria mês excluído nem série encerrada", () => {
    const { rule, transactions } = luz(null);
    expect(extendContinuous([rule], transactions.slice(0, -1), "2026-12-01").transactions).toEqual([]);
    expect(extendContinuous([{ ...rule, active: false }], [], "2028-01-01").transactions).toEqual([]);
  });

  it("série antiga de 12 meses continua, a menos que tenha sido encerrada", () => {
    const { rule, transactions } = luz(null);
    const antiga = { ...rule, generatedThrough: undefined };
    expect(extendContinuous([antiga], transactions.slice(0, 12), "2026-12-01").transactions).toHaveLength(2);
    expect(extendContinuous([antiga], transactions.slice(0, 5), "2026-12-01").transactions).toEqual([]);
  });

  it("editar este e os próximos muda também os meses que ainda serão gerados", () => {
    const { rule, transactions } = luz(null);
    const { changed, rule: nova } = applyEdit(
      transactions, [rule], { ...transactions[1], amountCents: 25000, dateISO: "2026-12-31" }, "future"
    );
    expect(changed).toHaveLength(13);
    expect(changed.find((t) => t.competenceMonth === "2027-02")).toMatchObject({ amountCents: 25000, dateISO: "2027-02-28" });
    expect(extendContinuous([nova!], transactions, "2027-01-02").transactions[0]).toMatchObject({
      amountCents: 25000, dateISO: "2028-01-31",
    });
  });

  it("editar só este não mexe nos outros", () => {
    const { rule, transactions } = luz(null);
    const { changed, rule: nova } = applyEdit(transactions, [rule], { ...transactions[1], amountCents: 1 }, "single");
    expect(changed.map((t) => t.id)).toEqual([transactions[1].id]);
    expect(nova).toBeUndefined();
  });
});

describe("grupos", () => {
  const membros = ["a", "b", "c"].map((id) => ({ id, name: id, isCurrentUser: id === "a" }));
  const despesa = (id: string, valor: number, pagador: string): GroupExpense => ({
    id, title: id, amountCents: valor, dateISO: "2026-01-10", paidByMemberId: pagador,
    splitMode: "equal", shares: splitEquallyCents(valor, ["a", "b", "c"]),
  });
  const despesas = [despesa("hotel", 10000, "a"), despesa("jantar", 5000, "b")];

  it("dividir por igual não perde nem cria centavos", () => {
    expect(splitEquallyCents(10000, ["a", "b", "c"]).map((s) => s.amountCents)).toEqual([3334, 3333, 3333]);
  });

  it("registrar os pagamentos sugeridos quita o grupo", () => {
    const antes = computeGroupSettlement(membros, despesas);
    const pagamentos = antes.transfers.map((t, i) => ({ id: `p${i}`, dateISO: "2026-01-11", ...t }));
    const depois = computeGroupSettlement(membros, despesas, pagamentos);
    expect(antes.transfers.length).toBeGreaterThan(0);
    expect(depois.transfers).toEqual([]);
    expect(depois.netBalances).toEqual({ a: 0, b: 0, c: 0 });
    expect(depois.totalSpentCents).toBe(15000);
  });

  it("mensagens usam o nome da pessoa, nunca \"Você\" como quem recebe", () => {
    const grupo: SplitGroup = {
      id: "g", name: "Praia", createdAtISO: "", status: "open", expenses: [despesa("hotel", 9000, "a")],
      members: [
        { id: "a", name: "Você", shareName: "Emília", pixKey: "emilia@pix", isCurrentUser: true },
        { id: "b", name: "Bia" }, { id: "c", name: "Caio" },
      ],
    };
    const acerto = computeGroupSettlement(grupo.members, grupo.expenses);
    const resumo = buildGroupSummary(grupo, acerto, "https://app");
    expect(resumo).toContain("pra *Emília*\nPix: emilia@pix\n");
    expect(resumo).toContain("(pago por Emília)");
    expect(resumo).not.toContain("Você");
    const cobranca = buildChargeMessage(grupo, acerto.transfers[0], "https://app");
    expect(cobranca).toMatch(/^Oi, Bia!/);
    expect(cobranca.replace(/\s/g, " ")).toContain("Você paga *R$ 30,00* pra *Emília*.  Pix: emilia@pix Toque pra copiar o Pix com o valor: https://app/pix#n=Em%C3%ADlia&v=3000&k=emilia%40pix");
    // Chave que o dono anotou por quem já entrou vai com aviso.
    const anotado = { ...grupo, members: grupo.members.map((m) => (m.id === "a" ? { ...m, isPixNoted: true } : m)) };
    expect(buildChargeMessage(anotado, acerto.transfers[0], "https://app")).toMatch(/&a=1$/m);
    expect(buildChargeMessage(anotado, acerto.transfers[0], "https://app")).toContain("emilia@pix (anotado por quem criou o grupo, confira)");
  });

  it("minha posição separa o que devo do que recebo", () => {
    const grupo = (expenses: GroupExpense[]): SplitGroup => ({
      id: "g", name: "g", createdAtISO: "", status: "open", members: membros, expenses,
    });
    expect(computeMyPosition([grupo([despesa("x", 9000, "a")]), grupo([despesa("y", 3000, "b")])])).toEqual({
      receiveCents: 6000, oweCents: 1000,
    });
  });
});

describe("leitura de nota", () => {
  const nota = {
    merchant: "Mercado", amountBRL: 10, amountCents: 1000, dateISO: "2026-12-20",
    suggestedCategory: "", suggestedType: "expense" as const, confidence: 0.9,
  };

  it("só salva em um toque com valor, data e confiança", () => {
    expect(receiptProblems(nota, "2026-12-28")).toEqual([]);
    expect(receiptProblems({ ...nota, amountCents: 0, dateISO: "" }, "2026-12-28")).toEqual(["o valor", "a data"]);
    expect(receiptProblems({ ...nota, dateISO: "2027-12-20" }, "2026-12-28")).toEqual(["a data"]);
    expect(receiptProblems({ ...nota, confidence: 0.3 }, "2026-12-28")).toEqual(["o valor e a data"]);
  });

  it("recusa data impossível", () => {
    expect(isValidDateISO("2026-02-30")).toBe(false);
    expect(isValidDateISO("2026-13-01")).toBe(false);
    expect(isValidDateISO("2028-02-29")).toBe(true);
  });

  it("categoria sugerida só vale se servir para o tipo escolhido", () => {
    expect(categoryForReceipt(DEFAULT_CATEGORIES, "expense", "moradia e contas")).toBe("cat_moradia");
    expect(categoryForReceipt(DEFAULT_CATEGORIES, "income", "Moradia e Contas")).toBe("cat_extras");
  });
});

describe("resumo do mês", () => {
  it("sobra por dia só no mês atual e com saldo", () => {
    expect(dailyAllowance(40000, "2026-12", "2026-12-28")).toEqual({ perDayCents: 10000, daysLeft: 4 });
    expect(dailyAllowance(40000, "2026-11", "2026-12-28")).toBeNull();
    expect(dailyAllowance(-1, "2026-12", "2026-12-28")).toBeNull();
  });

  it("contas trazem as atrasadas de outros meses e deixam as pagas no fim", () => {
    const contas = [
      gasto("2026-12-05", 1, { id: "paga", nature: "fixed" }),
      gasto("2026-12-20", 1, { id: "vence", nature: "fixed", status: "pending" }),
      gasto("2026-10-10", 1, { id: "atrasada", nature: "fixed", status: "pending" }),
      gasto("2026-12-21", 1, { id: "cafe" }),
    ];
    expect(listBills(contas, "2026-12", "2026-12-15").map((t) => t.id)).toEqual(["atrasada", "vence", "paga"]);
    expect(listBills(contas, "2027-01", "2026-12-15")).toEqual([]);
  });

  it("limites aparecem mesmo sem gasto, o mais apertado primeiro", () => {
    const [primeiro, ...resto] = computeBudgets([gasto("2026-12-01", 35000)], DEFAULT_CATEGORIES);
    expect(primeiro).toMatchObject({ category: { id: "cat_diarias" }, usage: 0.5 });
    expect(resto.every((b) => b.spentCents === 0)).toBe(true);
  });

  it("mês em andamento é comparado até o mesmo dia do mês anterior", () => {
    const lista = [gasto("2026-11-05", 10000), gasto("2026-11-25", 90000), gasto("2026-12-04", 30000)];
    const textos = (hoje: string) => computeInsights(lista, DEFAULT_CATEGORIES, "2026-12", hoje).map((i) => i.id);
    expect(textos("2026-12-10")).toEqual(["rise"]);
    expect(textos("2027-01-10")).toEqual(["drop"]);
  });
});

it("entrada a receber aparece na lista, mas só entra na conta depois de recebida", () => {
  const salario = gasto("2026-12-20", 500000, { type: "income", nature: "fixed", status: "pending", categoryId: "cat_salario" });
  const mes = [salario, gasto("2026-12-05", 100000, { status: "pending" })];
  expect(listBills(mes, "2026-12", "2026-12-10")).toContain(salario);
  expect(computePeriodMetrics(mes)).toMatchObject({ totalIncomeCents: 0, pendingIncomeCents: 500000, balanceCents: -100000 });
  expect(computeByCategory(mes, DEFAULT_CATEGORIES, "income")).toEqual([]);
  const recebido = mes.map((t) => ({ ...t, status: "paid" as const }));
  expect(computePeriodMetrics(recebido)).toMatchObject({ totalIncomeCents: 500000, pendingIncomeCents: 0, balanceCents: 400000 });
});

it("moldura do campo na foto: converte a posição e descarta o que não faz sentido", () => {
  expect(parseFieldBox([100, 200, 150, 600])).toEqual({ top: 10, left: 20, width: 40, height: 5 });
  for (const ruim of [undefined, [1, 2, 3], [500, 0, 100, 10], [0, 0, 10, 1200], ["0", 0, 1, 1]]) {
    expect(parseFieldBox(ruim)).toBeUndefined();
  }
});

describe("saldo que passa para o mês seguinte", () => {
  const entrada = (dateISO: string, amountCents: number, extra: Partial<Transaction> = {}) =>
    gasto(dateISO, amountCents, { type: "income", ...extra });

  it("sobra de dezembro soma em janeiro, na virada do ano", () => {
    const txs = [entrada("2026-12-05", 100000), gasto("2026-12-10", 70000), gasto("2027-01-02", 10000)];
    expect(computeMonthMetrics(txs, "2027-01")).toMatchObject({ carriedCents: 30000, balanceCents: -10000, closingCents: 20000 });
  });

  it("falta também passa, e acumula de um mês para o outro", () => {
    const txs = [gasto("2026-11-10", 50000), gasto("2026-12-10", 20000), entrada("2027-01-05", 60000)];
    expect(computeMonthMetrics(txs, "2027-01")).toMatchObject({ carriedCents: -70000, closingCents: -10000 });
    expect(computeMonthMetrics(txs, "2027-02")).toMatchObject({ carriedCents: -10000, closingCents: -10000 });
  });

  it("entrada a receber só passa depois de recebida; mês seguinte não pesa no anterior", () => {
    const txs = [entrada("2026-12-05", 90000, { status: "pending" }), gasto("2026-12-10", 20000, { status: "pending" }), gasto("2027-01-02", 5000)];
    expect(computeMonthMetrics(txs, "2027-01")).toMatchObject({ carriedCents: -20000, closingCents: -25000, openIncomeCents: 90000 });
    expect(computeMonthMetrics(txs, "2026-12")).toMatchObject({ carriedCents: 0, closingCents: -20000 });
  });
});
