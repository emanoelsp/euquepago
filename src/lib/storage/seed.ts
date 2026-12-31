import { buildFixedSeries } from "@/lib/finance/recurrence";
import { groupTransactions } from "@/lib/finance/groupLedger";
import { splitEquallyCents } from "@/lib/finance/splitwise";
import { getCurrentMonthKey, getTodayISO, shiftMonthKey } from "@/lib/utils";
import type { Card, Category, RecurrenceRule, SplitGroup, Transaction } from "@/types/finance";

export const DEFAULT_CATEGORIES: Category[] = [
  { id: "cat_salario", name: "Renda / Salário", type: "income", color: "#10b981" },
  { id: "cat_extras", name: "Entradas Extras", type: "income", color: "#06b6d4" },
  { id: "cat_cartoes", name: "Cartões de Crédito", type: "expense", color: "#2563eb", monthlyLimitCents: 80000 },
  { id: "cat_educacao", name: "Educação / Creche", type: "expense", color: "#f59e0b", monthlyLimitCents: 40000 },
  { id: "cat_moradia", name: "Moradia e Contas", type: "expense", color: "#16a34a", monthlyLimitCents: 190000 },
  { id: "cat_diarias", name: "Gastos do dia a dia", type: "expense", color: "#9333ea", monthlyLimitCents: 70000 },
  { id: "cat_transporte", name: "Combustível e Transporte", type: "expense", color: "#0284c7", monthlyLimitCents: 30000 },
  { id: "cat_outros", name: "Outros Pagamentos", type: "both", color: "#ef4444", monthlyLimitCents: 180000 },
];

/** Para quem começa do zero: limite é escolha da pessoa, não nossa. */
export const STARTER_CATEGORIES: Category[] = DEFAULT_CATEGORIES.map((category) => ({
  ...category,
  monthlyLimitCents: undefined,
}));

export function buildInitialSeedData(): {
  categories: Category[];
  recurrences: RecurrenceRule[];
  transactions: Transaction[];
  groups: SplitGroup[];
  cards: Card[];
} {
  const monthKey = getCurrentMonthKey();
  // Cinco meses para trás, para os gráficos terem o que mostrar.
  const pastMonths = [-5, -4, -3, -2, -1].map((offset) => shiftMonthKey(monthKey, offset));
  const recurrences: RecurrenceRule[] = [];
  const transactions: Transaction[] = [];

  // Tudo inventado: qualquer visitante sem login vê estes dados.
  const fixedSpecs = [
    { type: "income" as const, title: "Salário", amountCents: 520000, categoryId: "cat_salario", day: "05", months: null, status: "paid" as const },
    { type: "expense" as const, title: "Aluguel", amountCents: 145000, categoryId: "cat_moradia", day: "08", months: null, status: "paid" as const },
    { type: "expense" as const, title: "Curso de inglês", amountCents: 28000, categoryId: "cat_educacao", day: "15", months: 12, status: "paid" as const },
    { type: "expense" as const, title: "Conta de luz", amountCents: 18000, categoryId: "cat_moradia", day: "18", months: null, status: "pending" as const },
    { type: "expense" as const, title: "Internet", amountCents: 11000, categoryId: "cat_moradia", day: "28", months: null, status: "pending" as const },
  ];

  for (const spec of fixedSpecs) {
    const built = buildFixedSeries({
      type: spec.type,
      title: spec.title,
      amountCents: spec.amountCents,
      categoryId: spec.categoryId,
      startDateISO: `${pastMonths[0]}-${spec.day}`,
      repeatMonths: spec.months,
      firstInstallmentStatus: spec.status,
    });
    recurrences.push(built.rule);
    transactions.push(
      ...built.transactions.map((t) => ({
        ...t,
        status: t.competenceMonth < monthKey ? ("paid" as const) : t.competenceMonth === monthKey ? spec.status : ("pending" as const),
      }))
    );
  }

  const today = getTodayISO();
  const nowISO = new Date().toISOString();
  const dailySeeds: Transaction[] = [
    {
      id: "tx_seed_daily_1",
      type: "expense",
      nature: "variable",
      title: "Mercado",
      amountCents: 18640,
      dateISO: today,
      competenceMonth: monthKey,
      status: "paid",
      categoryId: "cat_diarias",
      createdAtISO: nowISO,
    },
    {
      id: "tx_seed_daily_2",
      type: "expense",
      nature: "variable",
      title: "Padaria",
      amountCents: 2350,
      dateISO: today,
      competenceMonth: monthKey,
      status: "paid",
      categoryId: "cat_diarias",
      createdAtISO: nowISO,
    },
    {
      id: "tx_seed_daily_3",
      type: "expense",
      nature: "variable",
      title: "Farmácia",
      amountCents: 4790,
      dateISO: today,
      competenceMonth: monthKey,
      status: "paid",
      categoryId: "cat_diarias",
      createdAtISO: nowISO,
    },
  ];

  transactions.push(...dailySeeds);

  const pastSpending = [
    { title: "Mercado", day: "06", categoryId: "cat_diarias", cents: [41200, 38900, 45300, 52100, 36800] },
    { title: "Combustível", day: "12", categoryId: "cat_transporte", cents: [18000, 22000, 16500, 24000, 19000] },
    { title: "Restaurante", day: "19", categoryId: "cat_diarias", cents: [9800, 14300, 7600, 18900, 12400] },
    { title: "Presente", day: "24", categoryId: "cat_outros", cents: [0, 12000, 0, 8000, 21000] },
  ];
  for (const { title, day, categoryId, cents } of pastSpending) {
    pastMonths.forEach((month, i) => {
      if (cents[i] === 0) return;
      transactions.push({
        id: `tx_seed_${title}_${i}`,
        type: "expense",
        nature: "variable",
        title,
        amountCents: cents[i],
        dateISO: `${month}-${day}`,
        competenceMonth: month,
        status: "paid",
        categoryId,
        createdAtISO: nowISO,
      });
    });
  }

  // Fatura do cartão: uma compra parcelada e o resto do mês.
  const card: Card = { id: "card_seed", name: "Cartão roxo", closingDay: 3, dueDay: 10, createdAtISO: nowISO };
  for (let index = 1; index <= 12; index++) {
    const month = shiftMonthKey(pastMonths[0], index - 1);
    const shared = {
      type: "expense" as const,
      nature: "variable" as const,
      amountCents: 31000,
      dateISO: `${month}-10`,
      competenceMonth: month,
      status: month <= monthKey ? ("paid" as const) : ("pending" as const),
      categoryId: "cat_cartoes",
      cardId: card.id,
      createdAtISO: nowISO,
    };
    transactions.push({
      ...shared,
      id: `tx_seed_geladeira_${index}`,
      title: "Geladeira",
      purchaseDateISO: `${shiftMonthKey(pastMonths[0], -1)}-20`,
      recurrenceId: "compra_seed_geladeira",
      installmentIndex: index,
      totalInstallments: 12,
    });
    if (month <= monthKey) {
      transactions.push({ ...shared, id: `tx_seed_farmacia_${index}`, title: "Farmácia e mercado", purchaseDateISO: `${shiftMonthKey(month, -1)}-18` });
    }
  }

  // Exemplo de grupo estilo Splitwise
  const m1 = "mem_eu";
  const m2 = "mem_convidado1";
  const m3 = "mem_convidado2";
  const m4 = "mem_convidado3";

  const sampleGroup: SplitGroup = {
    id: "grp_viagem_exemplo",
    name: "Viagem Fim de Semana (Exemplo)",
    description: "Rateio de hospedagem, mercado e pedágio",
    createdAtISO: nowISO,
    status: "open",
    members: [
      { id: m1, name: "Você", pixKey: "voce@exemplo.com", isCurrentUser: true },
      { id: m2, name: "Ana", pixKey: "ana@exemplo.com" },
      { id: m3, name: "Carlos" },
      { id: m4, name: "Mariana" },
    ],
    expenses: [
      {
        id: "gexp_1",
        title: "Hospedagem",
        amountCents: 120000,
        dateISO: `${monthKey}-20`,
        paidByMemberId: m1,
        splitMode: "equal",
        shares: splitEquallyCents(120000, [m1, m2, m3, m4]),
      },
      {
        id: "gexp_2",
        title: "Mercado e Café",
        amountCents: 32000,
        dateISO: `${monthKey}-21`,
        paidByMemberId: m2,
        splitMode: "equal",
        shares: splitEquallyCents(32000, [m1, m2, m3, m4]),
      },
      {
        id: "gexp_3",
        title: "Combustível e Pedágio",
        amountCents: 24000,
        dateISO: `${monthKey}-21`,
        paidByMemberId: m1,
        splitMode: "equal",
        shares: splitEquallyCents(24000, [m1, m2, m3, m4]),
      },
    ],
  };

  return {
    categories: DEFAULT_CATEGORIES,
    recurrences,
    transactions: [...transactions, ...groupTransactions(sampleGroup, DEFAULT_CATEGORIES)],
    groups: [sampleGroup],
    cards: [card],
  };
}
