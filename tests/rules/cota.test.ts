import { assertFails, assertSucceeds, type RulesTestEnvironment, type TokenOptions } from "@firebase/rules-unit-testing";
import { deleteDoc, doc, getDoc, setDoc } from "firebase/firestore";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import { quotaDay } from "@/lib/finance/receipt";
import { receiptQuotaKey } from "@/lib/finance/receiptQuotaKey";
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
const google = (email: string): TokenOptions => ({ email, email_verified: true, firebase: { sign_in_provider: "google.com", identities: {} } });
const facebook = (id: string, email?: string): TokenOptions => ({
  ...(email && { email }), email_verified: false,
  firebase: { sign_in_provider: "facebook.com", identities: { "facebook.com": [id] } },
});
const senha = (email: string, confirmado: boolean): TokenOptions => ({
  email, email_verified: confirmado, firebase: { sign_in_provider: "password", identities: { email: [email] } },
});
const ANA = google("ana@teste.com");
const BIA = google("bia@teste.com");

// Token sem assinatura: só o emulador aceita.
const token = (uid: string, identidade: object = ANA) =>
  `${parte({ alg: "none", typ: "JWT" })}.${parte({
    ...identidade, sub: uid, user_id: uid, aud: PROJETO, iss: `https://securetoken.google.com/${PROJETO}`,
    iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 3600,
  })}.`;
const caminho = async (identidade: object, dia = hoje) => `receiptUsage/${await receiptQuotaKey(identidade)}/days/${dia}`;
const contador = (uid: string, identidade: TokenOptions, path: string) =>
  doc(env.authenticatedContext(uid, identidade).firestore(), path);

it("conta cada leitura e para no limite do dia, por pessoa", async () => {
  expect(await consumeReceiptQuota(token("ana"), PROJETO)).toBe("ok");
  expect(await consumeReceiptQuota(token("ana"), PROJETO)).toBe("ok");
  await seed(env, { [await caminho(ANA)]: { receipts: 29 } });
  expect(await consumeReceiptQuota(token("ana"), PROJETO)).toBe("ok");
  expect(await consumeReceiptQuota(token("ana"), PROJETO)).toBe("denied");
  expect(await consumeReceiptQuota(token("bia", BIA), PROJETO)).toBe("ok");
});

it.each([
  ["mesmo e-mail", ANA, ANA],
  ["mesmo e-mail por outro login", ANA, senha("Ana@Teste.com", true)],
  ["mesma caixa de entrada com +", ANA, senha("ana+2@teste.com", true)],
  ["mesmo Facebook com outro e-mail", facebook("77", "ana@teste.com"), facebook("77", "outra@teste.com")],
])("excluir a conta e criar outra não zera a cota: %s", async (_caso, antes, depois) => {
  await seed(env, { [await caminho(antes)]: { receipts: 29 } });
  expect(await consumeReceiptQuota(token("conta-antiga", antes), PROJETO)).toBe("ok");
  expect(await consumeReceiptQuota(token("conta-nova", depois), PROJETO)).toBe("denied");
});

it("a pessoa não recupera a própria cota", async () => {
  const path = await caminho(ANA);
  await seed(env, { [path]: { receipts: 30 } });
  const cota = contador("ana", ANA, path);
  await assertFails(deleteDoc(cota));
  await assertFails(setDoc(cota, { receipts: 0 }));
  await assertFails(setDoc(cota, { receipts: 1 }));
});

it("só dá para apagar dia encerrado, e só o próprio", async () => {
  const ontem = await caminho(ANA, quotaDay(new Date(Date.now() - 24 * 60 * 60 * 1000)));
  const amanha = await caminho(ANA, quotaDay(new Date(Date.now() + 24 * 60 * 60 * 1000)));
  await seed(env, { [ontem]: { receipts: 3 }, [amanha]: { receipts: 3 } });
  await assertFails(deleteDoc(contador("bia", BIA, ontem)));
  await assertFails(deleteDoc(contador("ana", ANA, amanha)));
  await assertSucceeds(deleteDoc(contador("ana", ANA, ontem)));
});

it("ninguém lê nem gasta a cota de outra pessoa", async () => {
  const path = await caminho(ANA);
  await assertFails(getDoc(contador("bia", BIA, path)));
  await assertFails(setDoc(contador("bia", BIA, path), { receipts: 1 }));
  await assertFails(setDoc(contador("bia", senha("ana@teste.com", false), path), { receipts: 1 }));
  await assertSucceeds(setDoc(contador("ana", ANA, path), { receipts: 1 }));
});

it("o contador antigo, por conta, não aceita mais leitura nova", async () => {
  await assertFails(setDoc(contador("ana", ANA, `users/ana/usage/${hoje}`), { receipts: 1 }));
});

it("token ilegível não chega ao Firestore", async () => {
  expect(await consumeReceiptQuota("qualquer.coisa.aqui", PROJETO)).toBe("unauthenticated");
});

it("e-mail sem confirmação não lê notas, nem trocando o da conta Google", async () => {
  expect(await consumeReceiptQuota(token("ana", senha("ana@teste.com", false)), PROJETO)).toBe("unconfirmed");
  expect(await consumeReceiptQuota(token("ana", { ...ANA, email: "x1@teste.com", email_verified: false }), PROJETO)).toBe("unconfirmed");
  expect(await consumeReceiptQuota(token("ana", senha("ana@teste.com", true)), PROJETO)).toBe("ok");
});
