import { computeGroupSettlement, splitEquallyCents } from "@/lib/finance/splitwise";
import type { SplitGroup } from "@/types/finance";

/** A nota que a página inicial acompanha por todas as funções. Dados fictícios. */
export const RECEIPT = {
  merchant: "Boteco da Esquina",
  date: "05/12/2026",
  totalCents: 28_000,
  items: [
    { label: "1 Picanha na chapa", cents: 12_990 },
    { label: "4 Caldinho de feijão", cents: 5_600 },
    { label: "8 Chope", cents: 7_920 },
    { label: "2 Refrigerante", cents: 1_490 },
  ],
};

export const MONTH = {
  incomeCents: 520_000,
  fixed: [
    { label: "Aluguel", cents: 165_000 },
    { label: "Faculdade", cents: 36_000 },
    { label: "Luz", cents: 21_000 },
    { label: "Internet", cents: 12_000 },
  ],
};

export const LIMITS = [
  { label: "Lazer", spentCents: RECEIPT.totalCents, limitCents: 40_000 },
  { label: "Mercado", spentCents: 84_600, limitCents: 90_000 },
  { label: "Delivery", spentCents: 23_100, limitCents: 20_000 },
];

export const BY_CATEGORY = [
  { label: "Moradia", cents: 186_000 },
  { label: "Mercado", cents: 84_600 },
  { label: "Educação", cents: 36_000 },
  { label: "Lazer", cents: RECEIPT.totalCents },
  { label: "Delivery", cents: 23_100 },
  { label: "Internet", cents: 12_000 },
];

const sum = (items: { cents: number }[]) => items.reduce((total, item) => total + item.cents, 0);

export const FIXED_CENTS = sum(MONTH.fixed);
export const EXPENSE_CENTS = sum(BY_CATEGORY);
export const BALANCE_CENTS = MONTH.incomeCents - EXPENSE_CENTS;

export const EXPENSE_BY_MONTH = [
  { label: "Jul", cents: 312_000 },
  { label: "Ago", cents: 348_000 },
  { label: "Set", cents: 299_000 },
  { label: "Out", cents: 405_000 },
  { label: "Nov", cents: 331_000 },
  { label: "Dez", cents: EXPENSE_CENTS },
];

const members = [
  { id: "rafa", name: "Você", shareName: "Rafa", isCurrentUser: true, pixKey: "rafa@exemplo.com" },
  { id: "bia", name: "Bia" },
  { id: "caio", name: "Caio" },
  { id: "duda", name: "Duda" },
];

export const GROUP: SplitGroup = {
  id: "exemplo",
  name: "Boteco de sábado",
  createdAtISO: "2026-12-05",
  status: "open",
  members,
  expenses: [
    {
      id: "nota",
      title: RECEIPT.merchant,
      amountCents: RECEIPT.totalCents,
      dateISO: "2026-12-05",
      paidByMemberId: "rafa",
      splitMode: "equal",
      shares: splitEquallyCents(
        RECEIPT.totalCents,
        members.map((m) => m.id)
      ),
    },
  ],
};

export const SETTLEMENT = computeGroupSettlement(GROUP.members, GROUP.expenses);
