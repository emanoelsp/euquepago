import { NextRequest } from "next/server";
import { Type } from "@google/genai";
import { isValidDateISO, parseFieldBox } from "@/lib/finance/receipt";
import { readImage } from "@/lib/server/ocr";
import { DEFAULT_CATEGORIES } from "@/lib/storage/seed";

export const runtime = "nodejs";

const PROMPT = [
  "Analise este comprovante, nota fiscal, cupom térmico, boleto ou recibo Pix brasileiro.",
  "Extraia com precisão:",
  "1. merchant: nome curto do estabelecimento, pagador ou recebedor.",
  "2. amountBRL: valor total pago/recebido em reais como número decimal (ex: 154.90). Se não estiver legível, use 0; nunca estime.",
  "3. dateISO: data da transação no formato YYYY-MM-DD. Se não estiver legível, deixe vazio; nunca suponha.",
  `4. suggestedCategory: escolha uma entre [${DEFAULT_CATEGORIES.map((c) => c.name).join(", ")}].`,
  "5. suggestedType: 'income' se for recebimento/depósito/salário, ou 'expense' se for pagamento/compra.",
  "6. confidence: número de 0 a 1 representando a nitidez da leitura.",
  "7. notes: breve resumo dos itens principais ou forma de pagamento, se visível.",
  "8. amountBox e dateBox: onde o valor total e a data aparecem na imagem, como [ymin, xmin, ymax, xmax] normalizado de 0 a 1000. Omita o que não encontrar.",
].join("\n");

export async function POST(req: NextRequest) {
  return readImage(
    req,
    PROMPT,
    {
      type: Type.OBJECT,
      properties: {
        merchant: { type: Type.STRING },
        amountBRL: { type: Type.NUMBER },
        dateISO: { type: Type.STRING },
        suggestedCategory: { type: Type.STRING },
        suggestedType: { type: Type.STRING, enum: ["expense", "income"] },
        confidence: { type: Type.NUMBER },
        notes: { type: Type.STRING },
        amountBox: { type: Type.ARRAY, items: { type: Type.INTEGER } },
        dateBox: { type: Type.ARRAY, items: { type: Type.INTEGER } },
      },
      required: [
        "merchant",
        "amountBRL",
        "dateISO",
        "suggestedCategory",
        "suggestedType",
        "confidence",
      ],
    },
    (parsed) => {
      const amountBRL = Number(parsed.amountBRL) || 0;
      return {
        merchant: String(parsed.merchant || "Nota fiscal").slice(0, 120),
        amountBRL,
        amountCents: Math.round(amountBRL * 100),
        dateISO: isValidDateISO(String(parsed.dateISO)) ? parsed.dateISO : "",
        suggestedCategory: parsed.suggestedCategory || "",
        suggestedType: parsed.suggestedType === "income" ? "income" : "expense",
        confidence: typeof parsed.confidence === "number" ? parsed.confidence : 0,
        notes: String(parsed.notes || "").slice(0, 500),
        amountBox: amountBRL > 0 ? parseFieldBox(parsed.amountBox) : undefined,
        dateBox: parseFieldBox(parsed.dateBox),
      };
    }
  );
}
