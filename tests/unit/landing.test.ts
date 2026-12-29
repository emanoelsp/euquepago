import { expect, it } from "vitest";
import {
  BY_CATEGORY, EXPENSE_CENTS, FIXED_CENTS, LIMITS, RECEIPT, SETTLEMENT,
} from "@/lib/landingExample";

it("os números da página inicial fecham entre si", () => {
  expect(RECEIPT.items.reduce((s, i) => s + i.cents, 0)).toBe(RECEIPT.totalCents);
  // Tudo que não é fixo está nas categorias com limite.
  expect(FIXED_CENTS + LIMITS.reduce((s, l) => s + l.spentCents, 0)).toBe(EXPENSE_CENTS);
  for (const { label, spentCents } of LIMITS) {
    expect(BY_CATEGORY.find((c) => c.label === label)?.cents).toBe(spentCents);
  }
  expect(SETTLEMENT.transfers.map((t) => t.amountCents)).toEqual([7000, 7000, 7000]);
});
