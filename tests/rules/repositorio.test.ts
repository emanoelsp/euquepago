import type { RulesTestEnvironment } from "@firebase/rules-unit-testing";
import type { Firestore } from "firebase/firestore";
import { collectionGroup, doc, getDoc, getDocs } from "firebase/firestore";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import { FIRESTORE_SETTINGS } from "@/lib/firebase/client";
import { buildFixedSeries } from "@/lib/finance/recurrence";
import {
  deleteAccountDataFirestore,
  deleteTransactionsFirestore,
  loadFirestoreState,
  restoreBackupFirestore,
  upsertBatchTransactionsFirestore,
} from "@/lib/storage/repository";
import { buildInitialSeedData, DEFAULT_CATEGORIES } from "@/lib/storage/seed";
import type { SplitGroup } from "@/types/finance";
import { receiptQuotaKey } from "@/lib/finance/receiptQuotaKey";
import { createGroupFirestore, watchGroups } from "@/lib/storage/groupStore";
import { quotaDay } from "@/lib/finance/receipt";
import { criarAmbiente, seed } from "./helpers";

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await criarAmbiente();
});
afterAll(() => env.cleanup());
beforeEach(() => env.clearFirestore());

const grupos = (db: Firestore, uid: string) =>
  new Promise<SplitGroup[]>((resolve, reject) => {
    const parar = watchGroups(db, { uid, contacts: [] }, "Dona", (lista) => {
      setTimeout(() => parar());
      resolve(lista);
    }, reject);
  });
// Mesmas opções que o app usa ao abrir o Firestore.
const banco = (uid: string) => env.authenticatedContext(uid).firestore(FIRESTORE_SETTINGS) as unknown as Firestore;
const fixo = (repeatMonths: number | null) =>
  buildFixedSeries({
    type: "expense", title: "Luz", amountCents: 1000, categoryId: "cat_moradia",
    startDateISO: "2026-12-05", repeatMonths, notes: undefined,
  });

it("salva lançamento sem observação", async () => {
  const db = banco("ana");
  const { rule, transactions } = fixo(2);
  await upsertBatchTransactionsFirestore(db, "ana", transactions, [rule]);
  const salvo = await loadFirestoreState(db, "ana");
  expect(salvo.transactions).toHaveLength(2);
  expect(salvo.recurrences).toHaveLength(1);
});

it("restaura backup com recorrências e mais de 500 lançamentos", async () => {
  const db = banco("ana");
  const { rule, transactions } = fixo(1);
  const muitos = Array.from({ length: 620 }, (_, i) => ({ ...transactions[0], id: `t${i}` }));
  await restoreBackupFirestore(db, "ana", "Dona", {
    categories: DEFAULT_CATEGORIES, recurrences: [rule], transactions: muitos, groups: [], cards: [],
  });
  const salvo = await loadFirestoreState(db, "ana");
  expect(salvo.transactions).toHaveLength(620);
  expect(salvo.recurrences).toHaveLength(1);
});

it("cópia com grupo de outra conta entra como grupo próprio, sem duplicar ao repetir", async () => {
  const grupo: SplitGroup = {
    id: "g1", name: "Viagem", createdAtISO: "2026-01-01", status: "open", members: [], expenses: [],
    ownerUid: "bia", memberUids: ["bia"],
  };
  await createGroupFirestore(banco("bia"), "bia", "Dona", grupo);
  const copia = { categories: DEFAULT_CATEGORIES, recurrences: [], transactions: [], groups: [grupo], cards: [] };
  await restoreBackupFirestore(banco("ana"), "ana", "Dona", copia);
  await restoreBackupFirestore(banco("ana"), "ana", "Dona", copia);
  const daAna = await grupos(banco("ana"), "ana");
  expect(daAna.map((g) => [g.id, g.ownerUid])).toEqual([["g1_ana", "ana"]]);
  expect((await grupos(banco("bia"), "bia"))[0].id).toBe("g1");
});

it("excluir este e os próximos encerra a regra junto", async () => {
  const db = banco("ana");
  const { rule, transactions } = fixo(null);
  await upsertBatchTransactionsFirestore(db, "ana", transactions, [rule]);
  await deleteTransactionsFirestore(db, "ana", transactions.slice(1).map((t) => t.id), [{ ...rule, active: false }]);
  const salvo = await loadFirestoreState(db, "ana");
  expect(salvo.transactions).toHaveLength(1);
  expect(salvo.recurrences[0].active).toBe(false);
});

it("conta nova começa com categorias, sem limite que a pessoa não definiu", async () => {
  const salvo = await loadFirestoreState(banco("nova"), "nova");
  expect(salvo.categories.length).toBeGreaterThan(0);
  expect(salvo.categories.filter((c) => c.monthlyLimitCents)).toEqual([]);
});

it("excluir a conta apaga tudo da pessoa e nada das outras", async () => {
  const grupo: SplitGroup = { id: "g1", name: "Casa", createdAtISO: "2026-01-01", status: "open", members: [], expenses: [] };
  const { rule, transactions } = fixo(1);
  const muitos = Array.from({ length: 480 }, (_, i) => ({ ...transactions[0], id: `t${i}` }));
  await restoreBackupFirestore(banco("ana"), "ana", "Dona", {
    categories: DEFAULT_CATEGORIES, recurrences: [rule], transactions: muitos, groups: [grupo],
    cards: [{ id: "c1", name: "Roxo", closingDay: 3, dueDay: 10, createdAtISO: "2026-01-01" }],
  });
  await upsertBatchTransactionsFirestore(banco("bia"), "bia", transactions, [rule]);
  await createGroupFirestore(banco("bia"), "bia", "Dona", { ...grupo, id: "g2" });
  const identidade = { email: "ana@teste.com", email_verified: true };
  const leituras = `receiptUsage/${await receiptQuotaKey(identidade)}/days`;
  await seed(env, {
    [`users/ana/usage/${quotaDay()}`]: { receipts: 4 },
    [`${leituras}/2026-01-10`]: { receipts: 4 },
    [`${leituras}/${quotaDay()}`]: { receipts: 30 },
  });

  const dividido = [{ id: "m_ana", name: "Ana", contact: "ana@teste.com" }];
  await createGroupFirestore(banco("bia"), "bia", "Bia", { ...grupo, id: "g3", members: dividido });
  const ana = env.authenticatedContext("ana", identidade).firestore(FIRESTORE_SETTINGS) as unknown as Firestore;
  await deleteAccountDataFirestore(ana, { uid: "ana", contacts: [identidade.email] }, identidade);

  await env.withSecurityRulesDisabled(async (ctx) => {
    const caminhos = async (nome: string) =>
      (await getDocs(collectionGroup(ctx.firestore(), nome))).docs.map((d) => d.ref.path);
    for (const nome of ["transactions", "recurrences"]) {
      expect(await caminhos(nome)).toEqual([expect.stringContaining("users/bia/")]);
    }
    expect(await caminhos("categories")).toEqual([]);
    expect(await caminhos("cards")).toEqual([]);
    expect(await caminhos("usage")).toEqual([]);
    // O dia de hoje fica: é ele que impede zerar o limite criando outra conta.
    expect(await caminhos("days")).toEqual([`${leituras}/${quotaDay()}`]);
    expect(await caminhos("groups")).toEqual(["groups/g2", "groups/g3"]);
    // Sai do grupo dos outros, e o e-mail dela vai junto.
    expect((await getDoc(doc(ctx.firestore(), "groups/g3"))).data()).toMatchObject({ memberEmails: [], memberIdByKey: { bia: "" } });
  });
});

it("as rules aceitam tudo que o app grava: fixos, variáveis, grupo com pagamento e vínculo", async () => {
  const dados = buildInitialSeedData();
  const [grupo] = dados.groups;
  const [primeiro] = dados.transactions;
  await restoreBackupFirestore(banco("ana"), "ana", "Dona", {
    ...dados,
    transactions: [
      ...dados.transactions,
      { ...primeiro, id: "vinculo", notes: "do grupo", groupExpenseRef: { groupId: grupo.id, groupName: grupo.name } },
    ],
    groups: [{
      ...grupo,
      payments: [{ id: "p1", fromMemberId: grupo.members[1].id, toMemberId: grupo.members[0].id, amountCents: 100, dateISO: "2026-12-05" }],
    }],
  });
  const salvo = await loadFirestoreState(banco("ana"), "ana");
  expect(salvo.transactions).toHaveLength(dados.transactions.length + 1);
  expect(salvo.recurrences).toHaveLength(dados.recurrences.length);
  expect(salvo.cards).toEqual(dados.cards);
  expect(salvo.transactions.filter((t) => t.cardId)).not.toHaveLength(0);
  expect((await grupos(banco("ana"), "ana"))[0].payments).toHaveLength(1);
});
