import { NextRequest } from "next/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { POST as lerComprovante } from "@/app/api/ocr/payment/route";
import { POST } from "@/app/api/ocr/receipt/route";

const { gerar, ErroDaApi } = vi.hoisted(() => ({
  gerar: vi.fn(),
  ErroDaApi: class extends Error {
    status = 400;
  },
}));
vi.mock("@google/genai", () => ({
  GoogleGenAI: class {
    models = { generateContent: gerar };
  },
  ApiError: ErroDaApi,
  Type: {},
}));

const TOKEN = `x.${Buffer.from(JSON.stringify({ sub: "ana", email: "ana@teste.com", email_verified: true })).toString("base64url")}.x`;
const firestore = vi.fn();

beforeEach(() => {
  vi.stubEnv("GEMINI_API_KEY", "teste");
  vi.stubEnv("NEXT_PUBLIC_FIREBASE_PROJECT_ID", "projeto");
  vi.stubGlobal("fetch", firestore);
  vi.spyOn(console, "warn").mockImplementation(() => {});
  gerar.mockResolvedValue({ text: JSON.stringify({ merchant: "Mercado", amountBRL: 87.45, dateISO: "20/12", confidence: 0.9, amountBox: [800, 500, 850, 900] }) });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

const enviar = (token?: string, body: object = { imageBase64: "abc", mimeType: "image/jpeg" }) =>
  POST(
    new NextRequest("http://local/api/ocr/receipt", {
      method: "POST",
      headers: token ? { authorization: `Bearer ${token}` } : {},
      body: JSON.stringify(body),
    })
  );

it.each([
  ["sem login", undefined, 200, 401],
  ["token recusado pelo Firestore", TOKEN, 401, 401],
  ["limite do dia", TOKEN, 403, 429],
])("%s não gasta a cota do Gemini", async (_caso, token, respostaFirestore, esperado) => {
  firestore.mockResolvedValue(new Response("{}", { status: respostaFirestore }));
  expect((await enviar(token)).status).toBe(esperado);
  expect(gerar).not.toHaveBeenCalled();
});

it("identidade sem confirmação pede para confirmar o e-mail", async () => {
  const token = `x.${Buffer.from(JSON.stringify({ sub: "ana", email: "ana@teste.com" })).toString("base64url")}.x`;
  expect((await enviar(token)).status).toBe(403);
  expect(gerar).not.toHaveBeenCalled();
});

it("imagem inválida não consome leitura", async () => {
  expect((await enviar(TOKEN, { imageBase64: "abc", mimeType: "image/svg+xml" })).status).toBe(400);
  expect(firestore).not.toHaveBeenCalled();
});

it("com login, lê a nota e deixa vazia a data que não entendeu", async () => {
  firestore.mockResolvedValue(new Response("{}", { status: 200 }));
  const res = await enviar(TOKEN);
  expect(res.status).toBe(200);
  expect(await res.json()).toMatchObject({ amountCents: 8745, dateISO: "", amountBox: { top: 80, left: 50 } });
  expect(firestore.mock.calls[0][0]).toContain("https://firestore.googleapis.com/");
});

it("chave do Gemini recusada não culpa a foto", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  firestore.mockResolvedValue(new Response("{}", { status: 200 }));
  gerar.mockRejectedValue(new ErroDaApi("reason: API_KEY_INVALID"));
  const res = await enviar(TOKEN);
  expect(res.status).toBe(503);
  expect((await res.json()).error).toMatch(/não da sua foto/);
});

it("comprovante: devolve centavos e código limpos, e o que não entendeu vem vazio", async () => {
  firestore.mockResolvedValue(new Response("{}", { status: 200 }));
  gerar.mockResolvedValue({ text: JSON.stringify({ isPayment: true, isCompleted: "sim", amountBRL: 30.1, dateISO: "ontem", recipientName: " Ana ", transactionId: "e 12 a", confidence: 0.9 }) });
  const res = await lerComprovante(
    new NextRequest("http://local/api/ocr/payment", {
      method: "POST", headers: { authorization: `Bearer ${TOKEN}` }, body: JSON.stringify({ imageBase64: "abc", mimeType: "image/jpeg" }),
    })
  );
  expect(await res.json()).toEqual({
    isPayment: true, isCompleted: false, amountCents: 3010, dateISO: "", recipientName: "Ana", recipientKey: "", transactionId: "E12A", confidence: 0.9,
  });
});
