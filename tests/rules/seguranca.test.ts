import { assertFails, assertSucceeds, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, updateDoc, where } from "firebase/firestore";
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
    "groups/g1": { id: "g1", name: "Viagem", ownerUid: "ana", memberUids: ["ana", "bia"], members: [], expenses: [], createdAtISO: "2026-01-01", status: "open" },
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

  it("outra conta e quem não entrou não leem nem gravam", async () => {
    await assertFails(getDoc(doc(como("bia"), "users/ana/transactions/t1")));
    await assertFails(setDoc(doc(como("bia"), "users/ana/transactions/t1"), { title: "X" }));
    await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), "users/ana/transactions/t1")));
  });
});

describe("grupos", () => {
  it("membro lista os próprios grupos e edita", async () => {
    await assertSucceeds(getDocs(query(collection(como("bia"), "groups"), where("memberUids", "array-contains", "bia"))));
    await assertSucceeds(updateDoc(doc(como("bia"), "groups/g1"), { name: "Praia" }));
  });

  it("quem não é do grupo não lê nem grava", async () => {
    await assertFails(getDoc(doc(como("caio"), "groups/g1")));
    await assertFails(updateDoc(doc(como("caio"), "groups/g1"), { memberUids: ["caio"] }));
    await assertFails(deleteDoc(doc(como("caio"), "groups/g1")));
  });

  it("participante registra gasto e pagamento, mas não apaga nem mexe em quem tem acesso", async () => {
    const g1 = doc(como("bia"), "groups/g1");
    await assertSucceeds(updateDoc(g1, { expenses: [{ id: "e1" }], payments: [{ id: "p1" }] }));
    await assertFails(updateDoc(g1, { ownerUid: "bia" }));
    await assertFails(updateDoc(g1, { memberUids: ["bia"] }));
    await assertFails(updateDoc(g1, { memberUids: ["ana", "bia", "caio"] }));
    await assertFails(updateDoc(g1, { expenses: "quebra a tela dos outros" }));
    await assertFails(deleteDoc(g1));
  });

  it("só cria grupo em nome próprio, sem incluir a conta de outra pessoa", async () => {
    const criar = (id: string, ownerUid: string, memberUids: string[]) =>
      setDoc(doc(como("caio"), "groups", id), { id, name: "Casa", ownerUid, memberUids, members: [], expenses: [], createdAtISO: "2026-01-01", status: "open" });
    await assertSucceeds(criar("g2", "caio", ["caio"]));
    await assertFails(criar("g3", "ana", ["ana", "caio"]));
    await assertFails(criar("g4", "caio", ["caio", "ana"]));
  });

  it("o dono apaga o grupo", async () => {
    await assertSucceeds(deleteDoc(doc(como("ana"), "groups/g1")));
  });
});

it("coleção sem regra é negada e o cliente não grava no Storage", async () => {
  await assertFails(setDoc(doc(como("ana"), "outra/x"), { a: 1 }));
  await assertFails(uploadBytes(ref(env.authenticatedContext("ana").storage(), "users/ana/r.png"), new Uint8Array([1])));
});
