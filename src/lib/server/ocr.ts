import { NextRequest, NextResponse } from "next/server";
import { ApiError, GoogleGenAI, type Schema } from "@google/genai";
import { consumeReceiptQuota } from "@/lib/server/receiptQuota";

const ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp"];
// O 2.5 Flash foi desligado em 2026-12-01.
const DEFAULT_MODEL = "gemini-3.5-flash-lite";
const MAX_BASE64_LENGTH = 4_000_000;

const refuse = (error: string, status: number) => NextResponse.json({ error }, { status });

/** Confere login, imagem e cota, lê com o Gemini e devolve o que `toResult` montar. */
export async function readImage(
  req: NextRequest,
  prompt: string,
  responseSchema: Schema,
  toResult: (parsed: Record<string, unknown>) => object
): Promise<NextResponse> {
  try {
    const idToken = req.headers.get("authorization")?.match(/^Bearer (.+)$/)?.[1];
    if (!idToken) return refuse("Entre na sua conta para ler notas.", 401);

    const apiKey = process.env.GEMINI_API_KEY;
    const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
    if (!apiKey || !projectId) return refuse("O leitor de notas ainda não foi configurado neste ambiente.", 500);

    const body = await req.json().catch(() => null);
    const imageBase64: unknown = body?.imageBase64;
    const mimeType: unknown = body?.mimeType;
    if (typeof imageBase64 !== "string" || !imageBase64) return refuse("Imagem não enviada.", 400);
    if (typeof mimeType !== "string" || !ACCEPTED_TYPES.includes(mimeType)) {
      return refuse("Envie uma foto em JPG, PNG ou WebP.", 400);
    }
    if (imageBase64.length > MAX_BASE64_LENGTH) return refuse("A foto é grande demais.", 413);

    const quota = await consumeReceiptQuota(idToken, projectId);
    if (quota === "unauthenticated") return refuse("Sua sessão expirou. Entre de novo para ler notas.", 401);
    if (quota === "unconfirmed") return refuse("Confirme seu e-mail para ler notas.", 403);
    if (quota === "denied") {
      console.warn("Leitura recusada pela regra de receiptUsage: limite do dia, ou firestore.rules não publicada.");
      return refuse("Você chegou ao limite de leituras de hoje. Amanhã libera de novo.", 429);
    }

    const response = await new GoogleGenAI({ apiKey }).models.generateContent({
      model: process.env.GEMINI_MODEL || DEFAULT_MODEL,
      contents: [{ inlineData: { data: imageBase64, mimeType } }, { text: prompt }],
      config: { responseMimeType: "application/json", responseSchema },
    });
    return NextResponse.json(toResult(JSON.parse(response.text || "{}")));
  } catch (error) {
    console.error("Erro no OCR Gemini:", error);
    // Chave inválida ou sem permissão: outra foto não resolve.
    if (error instanceof ApiError && (error.message.includes("API_KEY_INVALID") || error.status === 403)) {
      return refuse("O leitor está fora do ar por um problema nosso, não da sua foto. Por enquanto, preencha à mão.", 503);
    }
    return refuse("Não foi possível ler a nota agora. Tente outra foto ou preencha à mão.", 500);
  }
}
