import { assertFails, assertSucceeds, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { ref, uploadBytes } from "firebase/storage";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import { criarAmbiente, seed } from "./helpers";

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await criarAmbiente();
});
afterAll(() => env.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await seed(env, {
    "users/ana/transactions/t1": { title: "Mercado", amountCents: 1000 },
  });
});

const como = (uid: string) => env.authenticatedContext(uid).firestore();

const lancamento = (id: string, extra: object = {}) => ({
  id, type: "expense", nature: "variable", title: "Luz", amountCents: 1000, dateISO: "2026-12-05",
  competenceMonth: "2026-12", status: "paid", categoryId: "cat_moradia", createdAtISO: "2026-12-05T10:00:00Z", ...extra,
});

describe("dados financeiros pessoais", () => {
  it.each([
    ["valor em texto", { amountCents: "1000" }],
    ["valor negativo", { amountCents: -1 }],
    ["valor quebrado", { amountCents: 10.5 }],
    ["data fora do formato", { dateISO: "05/12/2026" }],
    ["mês que não bate com a data", { competenceMonth: "2026-11" }],
    ["texto enorme", { title: "x".repeat(301) }],
    ["observação enorme", { notes: "x".repeat(2001) }],
    ["campo desconhecido", { plano: "pro" }],
    ["data da compra fora do formato", { cardId: "c1", purchaseDateISO: "05/12/2026" }],
    ["id de outro documento", { id: "outro" }],
  ])("recusa %s ao criar e ao editar", async (_caso, extra) => {
    const t9 = doc(como("ana"), "users/ana/transactions/t9");
    await assertFails(setDoc(t9, lancamento("t9", extra)));
    await assertSucceeds(setDoc(t9, lancamento("t9")));
    await assertFails(setDoc(t9, lancamento("t9", extra)));
  });

  it("o documento do usuário fica fechado: nada de plano ou papel gravado pelo cliente", async () => {
    await assertFails(setDoc(doc(como("ana"), "users/ana"), { role: "admin" }));
  });

  it("o dono lê e grava os próprios lançamentos", async () => {
    await assertSucceeds(getDoc(doc(como("ana"), "users/ana/transactions/t1")));
    await assertSucceeds(setDoc(doc(como("ana"), "users/ana/transactions/t2"), lancamento("t2")));
  });

  it("cartão: só da própria pessoa, só apelido e dias válidos, nunca o número", async () => {
    const cartao = { id: "c1", name: "Roxo", closingDay: 3, dueDay: 10, createdAtISO: "2026-12-05T10:00:00Z" };
    const c1 = doc(como("ana"), "users/ana/cards/c1");
    await assertSucceeds(setDoc(c1, cartao));
    for (const extra of [{ dueDay: 32 }, { closingDay: 0 }, { closingDay: "3" }, { name: "" }, { number: "4111" }, { id: "c2" }]) {
      await assertFails(setDoc(c1, { ...cartao, ...extra }));
    }
    await assertFails(getDoc(doc(como("bia"), "users/ana/cards/c1")));
    await assertFails(setDoc(doc(como("bia"), "users/ana/cards/c1"), cartao));
  });

  it("outra conta e quem não entrou não leem nem gravam", async () => {
    await assertFails(getDoc(doc(como("bia"), "users/ana/transactions/t1")));
    await assertFails(setDoc(doc(como("bia"), "users/ana/transactions/t1"), { title: "X" }));
    await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), "users/ana/transactions/t1")));
  });
});

it("coleção sem regra é negada e o cliente não grava no Storage", async () => {
  await assertFails(setDoc(doc(como("ana"), "outra/x"), { a: 1 }));
  await assertFails(uploadBytes(ref(env.authenticatedContext("ana").storage(), "users/ana/r.png"), new Uint8Array([1])));
});
