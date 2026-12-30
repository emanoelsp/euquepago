import type { Card, Category, RecurrenceRule, SplitGroup, Transaction } from "@/types/finance";

export function downloadBackup(data: {
  categories: Category[];
  recurrences: RecurrenceRule[];
  transactions: Transaction[];
  groups: SplitGroup[];
  cards: Card[];
}) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `eu-que-pago-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}
