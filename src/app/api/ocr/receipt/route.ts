import { NextRequest, NextResponse } from "next/server";
import { ApiError, GoogleGenAI, Type } from "@google/genai";
import { isValidDateISO, parseFieldBox } from "@/lib/finance/receipt";
import { consumeReceiptQuota } from "@/lib/server/receiptQuota";
import { DEFAULT_CATEGORIES } from "@/lib/storage/seed";

export const runtime = "nodejs";

const ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp"];
// O 2.5 Flash foi desligado em 2026-12-01.
const DEFAULT_MODEL = "gemini-3.5-flash-lite";
const MAX_BASE64_LENGTH = 4_000_000;

export async function POST(req: NextRequest) {
  try {
    const idToken = req.headers.get("authorization")?.match(/^Bearer (.+)$/)?.[1];
    if (!idToken) {
      return NextResponse.json({ error: "Entre na sua conta para ler notas." }, { status: 401 });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
    if (!apiKey || !projectId) {
      return NextResponse.json(
        { error: "O leitor de notas ainda não foi configurado neste ambiente." },
        { status: 500 }
      );
    }

    const body = await req.json().catch(() => null);
    const imageBase64: unknown = body?.imageBase64;
    const mimeType: unknown = body?.mimeType;

    if (typeof imageBase64 !== "string" || !imageBase64) {
      return NextResponse.json({ error: "Imagem não enviada." }, { status: 400 });
    }
    if (typeof mimeType !== "string" || !ACCEPTED_TYPES.includes(mimeType)) {
      return NextResponse.json({ error: "Envie uma foto em JPG, PNG ou WebP." }, { status: 400 });
    }
    if (imageBase64.length > MAX_BASE64_LENGTH) {
      return NextResponse.json({ error: "A foto é grande demais." }, { status: 413 });
    }

    const quota = await consumeReceiptQuota(idToken, projectId);
    if (quota === "unauthenticated") {
      return NextResponse.json({ error: "Sua sessão expirou. Entre de novo para ler notas." }, { status: 401 });
    }
    if (quota === "unconfirmed") {
      return NextResponse.json({ error: "Confirme seu e-mail para ler notas." }, { status: 403 });
    }
    if (quota === "denied") {
      console.warn("Leitura recusada pela regra de receiptUsage: limite do dia, ou firestore.rules não publicada.");
      return NextResponse.json(
        { error: "Você chegou ao limite de leituras de hoje. Amanhã libera de novo." },
        { status: 429 }
      );
    }

    const ai = new GoogleGenAI({ apiKey });

    const response = await ai.models.generateContent({
      model: process.env.GEMINI_MODEL || DEFAULT_MODEL,
      contents: [
        {
          inlineData: {
            data: imageBase64,
            mimeType,
          },
        },
        {
          text: [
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
          ].join("\n"),
        },
      ],
      config: {
        responseMimeType: "application/json",
        responseSchema: {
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
      },
    });

    const rawText = response.text || "{}";
    const parsed = JSON.parse(rawText);
    const amountBRL = Number(parsed.amountBRL) || 0;

    return NextResponse.json({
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
    });
  } catch (error) {
    console.error("Erro no OCR Gemini:", error);
    // Chave inválida ou sem permissão: outra foto não resolve.
    if (error instanceof ApiError && (error.message.includes("API_KEY_INVALID") || error.status === 403)) {
      return NextResponse.json(
        { error: "O leitor está fora do ar por um problema nosso, não da sua foto. Por enquanto, preencha à mão." },
        { status: 503 }
      );
    }
    return NextResponse.json(
      { error: "Não foi possível ler a nota agora. Tente outra foto ou preencha à mão." },
      { status: 500 }
    );
  }
}
