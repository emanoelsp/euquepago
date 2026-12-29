import type { Category, FieldBox, ReceiptOCRResult, TransactionType } from "@/types/finance";

const MIN_CONFIDENCE = 0.6;

/** Dia da cota de leituras. As rules usam o mesmo fuso para saber se o dia já encerrou. */
export function quotaDay(now = new Date()): string {
  return now.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
}

export function isValidDateISO(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

/** O Gemini devolve [topo, esquerda, base, direita] de 0 a 1000. Posição sem sentido vira "sem moldura". */
export function parseFieldBox(value: unknown): FieldBox | undefined {
  if (!Array.isArray(value) || value.length !== 4) return undefined;
  if (!value.every((n) => typeof n === "number" && n >= 0 && n <= 1000)) return undefined;
  const [top, left, bottom, right] = value.map((n) => n / 10);
  if (bottom <= top || right <= left) return undefined;
  return { top, left, width: right - left, height: bottom - top };
}

/** O que a pessoa precisa conferir antes de salvar; vazio = pode salvar em um toque. */
export function receiptProblems(result: ReceiptOCRResult, todayISO: string): string[] {
  const problems: string[] = [];
  if (result.amountCents <= 0) problems.push("o valor");
  if (!isValidDateISO(result.dateISO) || result.dateISO > todayISO) problems.push("a data");
  if (problems.length === 0 && result.confidence < MIN_CONFIDENCE) problems.push("o valor e a data");
  return problems;
}

/** Categoria sugerida pela leitura, se servir para o tipo escolhido; senão, a padrão do tipo. */
export function categoryForReceipt(categories: Category[], type: TransactionType, suggestedName: string): string {
  const fits = categories.filter((c) => c.type === type || c.type === "both");
  const fallbackId = type === "income" ? "cat_extras" : "cat_diarias";
  return (
    fits.find((c) => c.name.toLowerCase() === suggestedName.toLowerCase())?.id ??
    fits.find((c) => c.id === fallbackId)?.id ??
    fits[0]?.id ??
    "cat_outros"
  );
}
