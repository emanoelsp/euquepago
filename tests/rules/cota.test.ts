import { assertFails, assertSucceeds, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { deleteDoc, doc, setDoc } from "firebase/firestore";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import { quotaDay } from "@/lib/finance/receipt";
import { consumeReceiptQuota } from "@/lib/server/receiptQuota";
import { criarAmbiente, seed } from "./helpers";

const PROJETO = "demo-projeto";
const hoje = quotaDay();
let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await criarAmbiente();
});
afterAll(() => env.cleanup());
beforeEach(() => env.clearFirestore());

const parte = (valor: object) => Buffer.from(JSON.stringify(valor)).toString("base64url");
// Token sem assinatura: só o emulador aceita.
const token = (uid: string, provider = "google.com", confirmado = false) =>
  `${parte({ alg: "none", typ: "JWT" })}.${parte({
    sub: uid, user_id: uid, email_verified: confirmado, firebase: { sign_in_provider: provider, identities: {} }, aud: PROJETO, iss: `https://securetoken.google.com/${PROJETO}`,
    iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 3600,
  })}.`;

it("conta cada leitura e para no limite do dia, por pessoa", async () => {
  expect(await consumeReceiptQuota(token("ana"), PROJETO)).toBe("ok");
  expect(await consumeReceiptQuota(token("ana"), PROJETO)).toBe("ok");
  await seed(env, { [`users/ana/usage/${hoje}`]: { receipts: 29 } });
  expect(await consumeReceiptQuota(token("ana"), PROJETO)).toBe("ok");
  expect(await consumeReceiptQuota(token("ana"), PROJETO)).toBe("denied");
  expect(await consumeReceiptQuota(token("bia"), PROJETO)).toBe("ok");
});

it("a pessoa não recupera a própria cota", async () => {
  await seed(env, { [`users/ana/usage/${hoje}`]: { receipts: 30 } });
  const cota = doc(env.authenticatedContext("ana").firestore(), `users/ana/usage/${hoje}`);
  await assertFails(deleteDoc(cota));
  await assertFails(setDoc(cota, { receipts: 0 }));
  await assertFails(setDoc(cota, { receipts: 1 }));
});

it("só dá para apagar dia encerrado, e só o próprio", async () => {
  const ontem = quotaDay(new Date(Date.now() - 24 * 60 * 60 * 1000));
  const amanha = quotaDay(new Date(Date.now() + 24 * 60 * 60 * 1000));
  const cota = (quem: string, dia: string) => doc(env.authenticatedContext(quem).firestore(), `users/ana/usage/${dia}`);
  await seed(env, {
    [`users/ana/usage/${ontem}`]: { receipts: 3 },
    [`users/ana/usage/${amanha}`]: { receipts: 3 },
  });
  await assertFails(deleteDoc(cota("bia", ontem)));
  await assertFails(deleteDoc(cota("ana", amanha)));
  await assertSucceeds(deleteDoc(cota("ana", ontem)));
});

it("ninguém gasta a cota de outra conta", async () => {
  await assertFails(setDoc(doc(env.authenticatedContext("bia").firestore(), `users/ana/usage/${hoje}`), { receipts: 1 }));
  await assertSucceeds(setDoc(doc(env.authenticatedContext("ana").firestore(), `users/ana/usage/${hoje}`), { receipts: 1 }));
});

it("token ilegível não chega ao Firestore", async () => {
  expect(await consumeReceiptQuota("qualquer.coisa.aqui", PROJETO)).toBe("unauthenticated");
});

it("conta de e-mail e senha só lê notas depois de confirmar o e-mail", async () => {
  expect(await consumeReceiptQuota(token("ana", "password"), PROJETO)).toBe("unconfirmed");
  expect(await consumeReceiptQuota(token("ana", "password", true), PROJETO)).toBe("ok");
});
