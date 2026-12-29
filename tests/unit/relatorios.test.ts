import { describe, expect, it } from "vitest";
import { computeByCategory } from "@/lib/finance/analytics";
import { comparePeriods, computeMonthlyAverage, monthPeriod, yearPeriod } from "@/lib/finance/reports";
import { DEFAULT_CATEGORIES } from "@/lib/storage/seed";
import type { Transaction } from "@/types/finance";

let seq = 0;
const tx = (dateISO: string, amountCents: number, extra: Partial<Transaction> = {}): Transaction => ({
  id: `t${++seq}`, type: "expense", nature: "variable", title: "x", amountCents, dateISO,
  competenceMonth: dateISO.slice(0, 7), status: "paid", categoryId: "cat_diarias", createdAtISO: "", ...extra,
});

describe("comparação com o período anterior", () => {
  it("mês em andamento conta os dois lados até o mesmo dia", () => {
    const lista = [tx("2026-11-05", 100), tx("2026-11-25", 900), tx("2026-12-04", 300), tx("2026-12-20", 700)];
    const c = comparePeriods(lista, "monthly", monthPeriod("2026-12"), "2026-12-10")!;
    expect(c.isPartial).toBe(true);
    expect(c.previousPeriod).toEqual({ startISO: "2026-11-01", endISO: "2026-11-10" });
    expect([c.current.totalExpenseCents, c.previous.totalExpenseCents]).toEqual([300, 100]);
  });

  it("fevereiro encerrado é comparado com janeiro inteiro, até o dia 31", () => {
    const c = comparePeriods([tx("2027-01-31", 500)], "monthly", monthPeriod("2027-02"), "2027-05-01")!;
    expect(c.previousPeriod).toEqual({ startISO: "2027-01-01", endISO: "2027-01-31" });
    expect(c.previous.totalExpenseCents).toBe(500);
  });

  it("ano usa o ano anterior; período livre usa os mesmos dias logo antes", () => {
    const lista = [tx("2025-03-01", 1), tx("2026-02-27", 1)];
    expect(comparePeriods(lista, "annual", yearPeriod(2026), "2026-04-10")!.previousPeriod).toEqual({
      startISO: "2025-01-01", endISO: "2025-04-10",
    });
    const dezDias = { startISO: "2026-03-01", endISO: "2026-03-10" };
    expect(comparePeriods(lista, "custom", dezDias, "2026-05-01")!.previousPeriod).toEqual({
      startISO: "2026-02-19", endISO: "2026-02-28",
    });
  });

  it("sem lançamentos antes, não inventa comparação", () => {
    expect(comparePeriods([tx("2026-12-01", 1)], "monthly", monthPeriod("2026-12"), "2026-12-10")).toBeNull();
  });
});

describe("média por mês", () => {
  const lista = [tx("2026-09-10", 300), tx("2026-11-10", 600), tx("2026-12-10", 9000), tx("2027-01-10", 9000)];

  it("conta mês encerrado sem gasto, e ignora antes do primeiro uso, o mês atual e os futuros", () => {
    expect(computeMonthlyAverage(lista, "annual", yearPeriod(2026), "2026-12-15")).toMatchObject({
      months: 3, expenseCents: 300, balanceCents: -300,
    });
  });

  it("no relatório de um mês, usa os seis anteriores", () => {
    const longo = Array.from({ length: 9 }, (_, i) => tx(`2026-0${i + 1}-10`, (i + 1) * 100));
    expect(computeMonthlyAverage(longo, "monthly", monthPeriod("2026-09"), "2026-12-15")).toMatchObject({
      months: 6, expenseCents: 550,
    });
  });

  it("período livre só usa meses inteiros; sem nenhum encerrado, não há média", () => {
    const meioAMeio = { startISO: "2026-09-15", endISO: "2026-11-30" };
    expect(computeMonthlyAverage(lista, "custom", meioAMeio, "2026-12-15")).toMatchObject({ months: 2, expenseCents: 300 });
    expect(computeMonthlyAverage(lista, "annual", yearPeriod(2027), "2026-12-15")).toBeNull();
    expect(computeMonthlyAverage([], "annual", yearPeriod(2026), "2026-12-15")).toBeNull();
  });
});

it("entradas por categoria não misturam as saídas", () => {
  const lista = [tx("2026-12-01", 300, { type: "income", categoryId: "cat_salario" }),
    tx("2026-12-01", 100, { type: "income", categoryId: "cat_extras" }), tx("2026-12-01", 999)];
  expect(computeByCategory(lista, DEFAULT_CATEGORIES, "income").map((c) => [c.categoryId, c.sharePercent])).toEqual([
    ["cat_salario", 75], ["cat_extras", 25],
  ]);
});
