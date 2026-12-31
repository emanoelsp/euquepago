import { assertFails, assertSucceeds, type RulesTestEnvironment, type TokenOptions } from "@firebase/rules-unit-testing";
import {
  collection, deleteDoc, doc, FieldPath, getDoc, getDocs, query, setDoc, updateDoc, where, type Firestore,
} from "firebase/firestore";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import { FIRESTORE_SETTINGS } from "@/lib/firebase/client";
import {
  acceptInviteFirestore, addGroupMembersFirestore, createGroupFirestore, joinGroupFirestore, leaveGroupFirestore, readInviteFirestore,
  removeFromAllGroups, saveInviteFirestore, setGroupExpenseFirestore, setGroupPaymentFirestore,
  setGroupPlanFirestore, setGroupProfileFirestore, setMemberAccessFirestore, updateGroupMemberFirestore, watchGroups,
} from "@/lib/storage/groupStore";
import { groupTransactions } from "@/lib/finance/groupLedger";
import { syncGroupTransactionsFirestore } from "@/lib/storage/repository";
import { DEFAULT_CATEGORIES } from "@/lib/storage/seed";
import type { GroupExpense, GroupPayment, SplitGroup } from "@/types/finance";
import { criarAmbiente, seed } from "./helpers";

let env: RulesTestEnvironment;
beforeAll(async () => {
  env = await criarAmbiente();
});
afterAll(() => env.cleanup());

const conta = (uid: string, extra: TokenOptions = {}) =>
  env.authenticatedContext(uid, { email: `${uid}@teste.com`, email_verified: true, ...extra })
    .firestore(FIRESTORE_SETTINGS) as unknown as Firestore;
const g1 = (db: Firestore) => doc(db, "groups/g1");

const grupo: SplitGroup = {
  id: "g1", name: "Praia", createdAtISO: "2027-01-01", status: "open", expenses: [],
  members: [
    { id: "eu", name: "Você", isCurrentUser: true },
    { id: "m_bia", name: "Bia", contact: "bia@teste.com" },
    { id: "m_caio", name: "Caio", contact: "caio@teste.com" },
    { id: "m_dan", name: "Dan" },
  ],
};
const gasto = (id: string, paidByMemberId = "eu"): GroupExpense => ({
  id, title: id, amountCents: 3000, dateISO: "2027-01-05", paidByMemberId, splitMode: "equal",
  shares: [{ memberId: "eu", amountCents: 1500 }, { memberId: "m_bia", amountCents: 1500 }],
});
const DEVE = { fromMemberId: "m_bia", toMemberId: "eu", amountCents: 1500 };
const plano = { t1: DEVE, t2: { fromMemberId: "m_caio", toMemberId: "m_bia", amountCents: 700 }, t3: { ...DEVE, toMemberId: "m_dan" } };
const pagamento = (id: keyof typeof plano, extra: Partial<GroupPayment> = {}): GroupPayment => ({
  id, ...plano[id], dateISO: "2027-01-10", status: "paid", via: "receipt", ...extra,
});
const pagar = (uid: string, p: GroupPayment) => setGroupPaymentFirestore(conta(uid), uid, "g1", p.id, p);
const fechar = () => setGroupPlanFirestore(conta("ana"), "g1", plano);

beforeEach(async () => {
  await env.clearFirestore();
  await createGroupFirestore(conta("ana"), "ana", "Ana", grupo);
  await Promise.all(["bia", "caio"].map((uid) => acceptInviteFirestore(conta(uid), "g1", `${uid}@teste.com`)));
});

const ver = (uid: string, db = conta(uid), contacts = [`${uid}@teste.com`]) =>
  new Promise<SplitGroup[]>((resolve, reject) => {
    const parar = watchGroups(db, { uid, contacts }, uid, (grupos) => {
      setTimeout(() => parar());
      resolve(grupos);
    }, reject);
  });

it("quem foi posto pelo e-mail vê o grupo, como ele mesmo; quem não foi não vê", async () => {
  const [visto] = await ver("bia");
  expect(visto.members.map((m) => [m.name, Boolean(m.isCurrentUser), m.hasAccess])).toEqual([
    ["Ana", false, true], ["Você", true, true], ["Caio", false, true], ["Dan", false, false],
  ]);
  expect((await ver("ana"))[0].members[0]).toMatchObject({ name: "Você", isCurrentUser: true });
  expect(await ver("eva")).toEqual([]);
  await assertFails(getDoc(g1(conta("eva"))));
});

it("e-mail sem confirmação não abre o grupo de ninguém", async () => {
  const falsa = conta("falsa", { email: "bia@teste.com", email_verified: false });
  await assertFails(getDoc(g1(falsa)));
  await assertFails(getDocs(query(collection(falsa, "groups"), where("memberEmails", "array-contains", "bia@teste.com"))));
});

it("gasto de uma conta chega na outra em tempo real, sem recarregar", async () => {
  const vistos: string[][] = [];
  const parar = watchGroups(conta("bia"), { uid: "bia", contacts: ["bia@teste.com"] }, "Bia",
    ([g]) => vistos.push(g?.expenses.map((e) => e.id) ?? []), (e) => { throw e; });
  await expect.poll(() => vistos.length).toBeGreaterThan(0);
  await setGroupExpenseFirestore(conta("ana"), "ana", "g1", "hotel", gasto("hotel"));
  await expect.poll(() => vistos.at(-1)).toEqual(["hotel"]);
  parar();
});

it("duas pessoas lançando ao mesmo tempo: os dois gastos ficam", async () => {
  await Promise.all([
    setGroupExpenseFirestore(conta("ana"), "ana", "g1", "hotel", gasto("hotel")),
    setGroupExpenseFirestore(conta("bia"), "bia", "g1", "mercado", gasto("mercado", "m_bia")),
  ]);
  expect((await ver("caio"))[0].expenses.map((e) => e.id).sort()).toEqual(["hotel", "mercado"]);
});

it("só quem lançou ou o dono apaga o gasto, e ninguém edita", async () => {
  await setGroupExpenseFirestore(conta("bia"), "bia", "g1", "a", gasto("a"));
  await setGroupExpenseFirestore(conta("bia"), "bia", "g1", "b", gasto("b"));
  await assertFails(setGroupExpenseFirestore(conta("caio"), "caio", "g1", "a", null));
  await assertFails(setGroupExpenseFirestore(conta("bia"), "bia", "g1", "a", { ...gasto("a"), amountCents: 1 }));
  await assertSucceeds(setGroupExpenseFirestore(conta("bia"), "bia", "g1", "a", null));
  await assertSucceeds(setGroupExpenseFirestore(conta("ana"), "ana", "g1", "b", null));
});

it("gasto malformado, em nome de outro ou escondido junto de outro é recusado", async () => {
  const bia = conta("bia");
  const lancar = (e: object) => setGroupExpenseFirestore(bia, "bia", "g1", "x", { ...gasto("x"), ...e } as GroupExpense);
  await assertFails(lancar({ amountCents: "3000" }));
  await assertFails(lancar({ title: "x".repeat(301) }));
  await assertFails(lancar({ extra: 1 }));
  await assertFails(updateDoc(g1(bia), "expenseById.x", { ...gasto("x"), byUid: "ana" }, "lastChange", { id: "x", byUid: "bia" }));
  await assertFails(updateDoc(g1(bia),
    "expenseById.x", { ...gasto("x"), byUid: "bia" }, "expenseById.y", { ...gasto("y"), byUid: "ana" },
    "lastChange", { id: "x", byUid: "bia" }));
});

it("participante não mexe em acesso, dono, nome, fechamento nem apaga o grupo", async () => {
  const bia = conta("bia");
  await assertFails(setMemberAccessFirestore(bia, "g1", "m_dan", null, "eva@teste.com"));
  await assertFails(updateDoc(g1(bia), { ownerUid: "bia" }));
  await assertFails(updateDoc(g1(bia), { name: "Meu" }));
  await assertFails(updateDoc(g1(bia), new FieldPath("memberIdByKey", "bia@teste.com"), "eu"));
  await assertFails(setGroupPlanFirestore(bia, "g1", plano));
  await assertFails(deleteDoc(g1(bia)));
});

it("dono dá e tira acesso; quem saiu deixa de ver", async () => {
  await setGroupProfileFirestore(conta("bia"), "g1", "m_bia", { shareName: "Beatriz", pixKey: "bia@pix" });
  await setMemberAccessFirestore(conta("ana"), "g1", "m_bia", "bia@teste.com", null);
  expect(JSON.stringify((await getDoc(g1(conta("ana")))).data())).not.toMatch(/bia@|Beatriz/);
  expect(await ver("bia")).toEqual([]);
  await addGroupMembersFirestore(conta("ana"), "g1", [{ id: "m_eva", name: "Eva", contact: "eva@teste.com" }]);
  expect((await ver("eva"))[0].members.find((m) => m.isCurrentUser)?.id).toBe("m_eva");
});

it("a pessoa sai sozinha, e só tira a si mesma", async () => {
  await setGroupProfileFirestore(conta("bia"), "g1", "m_bia", { shareName: "Beatriz", pixKey: "bia@pix" });
  await assertFails(leaveGroupFirestore(conta("bia"), "g1", "m_caio", "caio@teste.com"));
  await assertSucceeds(leaveGroupFirestore(conta("bia"), "g1", "m_bia", "bia@teste.com"));
  expect(await ver("bia")).toEqual([]);
  expect(JSON.stringify((await getDoc(g1(conta("ana")))).data())).not.toMatch(/bia@|Beatriz/);
});

it("cada um muda só o próprio Pix", async () => {
  await assertSucceeds(setGroupProfileFirestore(conta("bia"), "g1", "m_bia", { pixKey: "bia@pix" }));
  await assertFails(setGroupProfileFirestore(conta("bia"), "g1", "eu", { pixKey: "golpe@pix" }));
  await assertFails(setGroupProfileFirestore(conta("bia"), "g1", "m_bia", { pixKey: "x".repeat(201) }));
});

it("dono não troca nem apaga o Pix de quem tem acesso, nem assume o lugar de outro", async () => {
  const ana = conta("ana");
  await setGroupProfileFirestore(conta("bia"), "g1", "m_bia", { pixKey: "bia@pix" });
  await assertFails(setGroupProfileFirestore(ana, "g1", "m_bia", { pixKey: "ana@pix" }));
  await assertFails(updateDoc(g1(ana), "profiles", {}));
  await assertFails(updateDoc(g1(ana), { name: "Praia 2", "profiles.m_bia.pixKey": "ana@pix" }));
  await assertFails(updateDoc(g1(ana), "memberIdByKey.ana", "m_bia"));
  await assertSucceeds(updateDoc(g1(ana), { name: "Praia 2" }));
  await assertSucceeds(setGroupProfileFirestore(ana, "g1", "eu", { pixKey: "ana@pix" }));
});

it("grupo malfeito por outra conta não derruba os outros, e dá para sair dele", async () => {
  const base = (await getDoc(g1(conta("ana")))).data()!;
  for (const [id, alvo] of [["ruim1", 5], ["ruim2", ""], ["ruim3", "__x__"], ["ruim4", "x".repeat(1600)]] as const) {
    await setDoc(doc(conta("eva"), "groups", id), {
      ...base, id, ownerUid: "eva", memberUids: ["eva"], memberEmails: ["bia@teste.com"], profiles: {},
      memberIdByKey: { eva: "eu", "bia@teste.com": alvo }, pendingByKey: { "bia@teste.com": "x" }, members: [null, 3], paymentById: { x: null }, expenseById: { x: 1 },
    });
  }
  expect((await ver("bia")).map((g) => g.id)).toEqual(["g1"]);
  await removeFromAllGroups(conta("bia"), { uid: "bia", contacts: ["bia@teste.com"] });
  expect((await getDocs(query(collection(conta("bia"), "groups"), where("memberEmails", "array-contains", "bia@teste.com")))).size).toBe(0);
});

it("racha fechado não recebe nem perde gasto; reaberto, recebe", async () => {
  await setGroupExpenseFirestore(conta("bia"), "bia", "g1", "a", gasto("a"));
  await fechar();
  await assertFails(setGroupExpenseFirestore(conta("bia"), "bia", "g1", "b", gasto("b")));
  await assertFails(setGroupExpenseFirestore(conta("bia"), "bia", "g1", "a", null));
  await setGroupPlanFirestore(conta("ana"), "g1", null);
  await assertSucceeds(setGroupExpenseFirestore(conta("bia"), "bia", "g1", "b", gasto("b")));
});

it("comprovante: só quem deve, com o racha fechado e o valor do plano", async () => {
  await assertFails(pagar("bia", pagamento("t1")));
  await fechar();
  await assertFails(pagar("caio", pagamento("t1")));
  await assertFails(pagar("bia", pagamento("t1", { amountCents: 1 })));
  await assertFails(pagar("bia", pagamento("t1", { via: "manual" })));
  // Trocar quem recebe por alguém sem acesso, ou inventar um pagamento fora do plano.
  await assertFails(pagar("bia", pagamento("t1", { toMemberId: "m_dan", via: "manual" })));
  await assertFails(pagar("bia", { ...pagamento("t1", { toMemberId: "m_dan", via: "manual" }), id: "fora" }));
  await assertSucceeds(pagar("bia", pagamento("t1", { status: "pending", reasons: ["valor"] })));
  await assertSucceeds(pagar("bia", pagamento("t1", { status: "pending" })));
  // Ninguém quita a própria dívida, nem depois de o comprovante ser conferido.
  await assertFails(pagar("bia", pagamento("t1")));
  await assertFails(pagar("caio", pagamento("t2")));
  await assertSucceeds(pagar("ana", pagamento("t1", { via: "manual" })));
  await assertFails(setGroupPaymentFirestore(conta("bia"), "bia", "g1", "t1", null));
});

it("quem recebe confirma e contesta; contestado, quem deve não volta para pago nem apaga", async () => {
  await fechar();
  await pagar("bia", pagamento("t1", { status: "pending" }));
  await assertSucceeds(pagar("ana", pagamento("t1", { status: "pending", contested: true })));
  await assertFails(pagar("bia", pagamento("t1")));
  await assertFails(pagar("bia", pagamento("t1", { contested: true })));
  await assertFails(setGroupPaymentFirestore(conta("bia"), "bia", "g1", "t1", null));
  await assertSucceeds(pagar("bia", pagamento("t1", { status: "pending", contested: true })));
  await assertSucceeds(pagar("ana", pagamento("t1", { via: "manual" })));
});

it("o dono devedor também não confirma por quem recebe", async () => {
  await setGroupPlanFirestore(conta("ana"), "g1", { t9: { fromMemberId: "eu", toMemberId: "m_bia", amountCents: 50 } });
  const p = { id: "t9", fromMemberId: "eu", toMemberId: "m_bia", amountCents: 50, dateISO: "2027-01-10", status: "paid" as const };
  await assertFails(pagar("ana", { ...p, via: "manual" }));
  await assertSucceeds(pagar("bia", { ...p, via: "manual" }));
});

it("por quem não usa o app, qualquer participante marca como pago", async () => {
  await fechar();
  await assertSucceeds(pagar("caio", pagamento("t3", { via: "manual" })));
  await assertSucceeds(pagar("bia", pagamento("t3")));
});

it("grupo antigo, em listas, é convertido pelo dono sem perder nada", async () => {
  await seed(env, {
    "groups/velho": {
      id: "velho", name: "Casa", ownerUid: "leo", memberUids: ["leo"], createdAtISO: "2026-01-01", status: "open",
      members: [{ id: "eu", name: "Você", isCurrentUser: true }, { id: "m_bia", name: "Bia", contact: "bia@teste.com" }],
      expenses: [gasto("luz")], payments: [{ id: "p1", fromMemberId: "m_bia", toMemberId: "eu", amountCents: 5, dateISO: "2026-02-01" }],
    },
  });
  const parar = watchGroups(conta("leo"), { uid: "leo", contacts: ["leo@teste.com"] }, "Leo", () => {}, (e) => { throw e; });
  await expect.poll(async () => (await getDoc(doc(conta("leo"), "groups/velho"))).data()?.memberIdByKey).toEqual({ leo: "eu" });
  parar();
  const [g] = await ver("leo");
  // O e-mail anotado antes de existir compartilhamento não vira acesso.
  expect((await ver("bia")).map((v) => v.id)).toEqual(["g1"]);
  expect([g.members[0].name, g.expenses[0].id, g.payments?.[0].id]).toEqual(["Você", "luz", "p1"]);
});

it("ninguém cria grupo em nome de outra conta, nem acesso fora da lista", async () => {
  const base = (await getDoc(g1(conta("ana")))).data()!;
  const criar = (extra: object) => setDoc(doc(conta("caio"), "groups/g9"), { ...base, id: "g9", ownerUid: "caio", memberUids: ["caio"], memberEmails: [], pendingByKey: {}, memberIdByKey: { caio: "eu" }, ...extra });
  await assertFails(criar({ ownerUid: "ana", memberUids: ["ana"], memberIdByKey: { ana: "eu" } }));
  await assertFails(criar({ memberUids: ["caio", "ana"] }));
  await assertFails(criar({ memberIdByKey: { caio: "eu", ana: "m_bia" } }));
  await assertFails(criar({ segredo: 1 }));
  const comBia = { memberEmails: ["bia@teste.com"], memberIdByKey: { caio: "eu", "bia@teste.com": "m_bia" } };
  // Sem passar pelo convite, ou ligando a Bia ao participante de quem criou.
  await assertFails(criar(comBia));
  await assertFails(criar({ ...comBia, memberIdByKey: { caio: "eu", "bia@teste.com": "eu" }, pendingByKey: { "bia@teste.com": "eu" } }));
  await assertSucceeds(setDoc(doc(conta("caio"), "groups/g8"), { ...base, id: "g8", ownerUid: "caio", memberUids: ["caio"], profiles: {}, ...comBia, pendingByKey: { "bia@teste.com": "m_bia" } }));
  await assertFails(criar({ profiles: { m_bia: { pixKey: "golpe@pix" } } }));
  await assertSucceeds(criar({}));
});

const FONE = "+5511988887777";
const comFone = (uid: string, phone_number = FONE) =>
  env.authenticatedContext(uid, { phone_number }).firestore(FIRESTORE_SETTINGS) as unknown as Firestore;
const LINK = { id: "a".repeat(32), expiresAtISO: new Date(Date.now() + 7 * 86_400_000).toISOString() };
const ligarLink = async (extra = {}) => {
  const [g] = await ver("ana");
  await saveInviteFirestore(conta("ana"), "ana", g, { ...LINK, ...extra }, "Ana");
};
const eva = { uid: "eva", contacts: ["eva@teste.com"] };

it("chamado pelo celular: vê o convite, e só depois de aceitar lança gasto", async () => {
  await addGroupMembersFirestore(conta("ana"), "g1", [{ id: "m_eva", name: "Eva", contact: FONE }]);
  const db = comFone("eva");
  const lancar = () => setGroupExpenseFirestore(db, "eva", "g1", "x", gasto("x"));
  expect(await ver("eva", db, [FONE])).toMatchObject([{ id: "g1", isInvite: true }]);
  await assertFails(lancar());
  await assertFails(setGroupProfileFirestore(db, "g1", "m_eva", { pixKey: "eva@pix" }));
  // Ninguém aceita no lugar dela, nem quem criou.
  await assertFails(acceptInviteFirestore(conta("ana"), "g1", FONE));
  await assertFails(acceptInviteFirestore(conta("bia"), "g1", FONE));
  await assertFails(getDoc(g1(comFone("outra", "+5511900000000"))));
  await assertSucceeds(acceptInviteFirestore(db, "g1", FONE));
  await assertSucceeds(lancar());
  expect((await ver("eva", db, [FONE]))[0].isInvite).toBeUndefined();
});

it("recusar tira o contato do grupo, e o dono não põe ninguém sem convite", async () => {
  await addGroupMembersFirestore(conta("ana"), "g1", [{ id: "m_eva", name: "Eva", contact: FONE }]);
  await assertSucceeds(leaveGroupFirestore(comFone("eva"), "g1", "m_eva", FONE));
  expect(JSON.stringify((await getDoc(g1(conta("ana")))).data())).not.toContain(FONE);
  await assertFails(updateDoc(g1(conta("ana")), "memberEmails", ["bia@teste.com", "caio@teste.com", FONE], new FieldPath("memberIdByKey", FONE), "m_dan"));
});

it("quem ainda não aceitou não segura o pagamento dos outros", async () => {
  await setMemberAccessFirestore(conta("ana"), "g1", "m_dan", null, "dan@teste.com");
  await fechar();
  await assertSucceeds(pagar("caio", pagamento("t3", { via: "manual" })));
});

it("entra pelo link como alguém da lista; o mesmo nome não serve para dois", async () => {
  await ligarLink();
  const convite = (await readInviteFirestore(conta("eva"), LINK.id))!;
  expect(convite).toMatchObject({ groupName: "Praia", inviterName: "Ana", people: [{ id: "m_dan", name: "Dan" }] });
  await assertSucceeds(joinGroupFirestore(conta("eva"), eva, convite, { memberId: "m_dan" }));
  expect((await ver("eva"))[0].members.find((m) => m.isCurrentUser)?.id).toBe("m_dan");
  await assertFails(joinGroupFirestore(comFone("leo"), { uid: "leo", contacts: [FONE] }, convite, { memberId: "m_dan" }));
  await assertSucceeds(joinGroupFirestore(comFone("leo"), { uid: "leo", contacts: [FONE] }, convite, { name: "Leo" }));
  expect((await ver("ana"))[0].members.map((m) => m.name)).toEqual(["Você", "Bia", "Caio", "Dan", "Leo"]);
});

it("sem o link ninguém entra, nem toma o lugar de quem já está", async () => {
  await ligarLink();
  const db = conta("eva");
  const convite = { id: LINK.id, groupId: "g1", groupName: "", inviterName: "", people: [] };
  await assertFails(joinGroupFirestore(db, eva, { ...convite, id: "b".repeat(32) }, { memberId: "m_dan" }));
  await assertFails(updateDoc(g1(db), "memberEmails", ["bia@teste.com", "caio@teste.com", "eva@teste.com"], new FieldPath("memberIdByKey", "eva@teste.com"), "m_dan"));
  for (const memberId of ["m_bia", "eu", "inventado"]) await assertFails(joinGroupFirestore(db, eva, convite, { memberId }));
  await assertFails(joinGroupFirestore(db, { uid: "eva", contacts: ["leo@teste.com"] }, convite, { memberId: "m_dan" }));
  await assertFails(getDocs(collection(db, "groupInvites")));
  await assertFails(saveInviteFirestore(db, "eva", (await ver("ana"))[0], { ...LINK, id: "c".repeat(32) }, "Eva"));
});

it("link vencido, trocado ou de quem perdeu o acesso não abre mais", async () => {
  await ligarLink({ expiresAtISO: new Date(Date.now() - 1000).toISOString() });
  expect(await readInviteFirestore(conta("eva"), LINK.id)).toBeNull();
  await ligarLink();
  const convite = (await readInviteFirestore(conta("bia"), LINK.id))!;
  await setMemberAccessFirestore(conta("ana"), "g1", "m_bia", "bia@teste.com", null);
  await assertFails(joinGroupFirestore(conta("bia"), { uid: "bia", contacts: ["bia@teste.com"] }, convite, { memberId: "m_dan" }));
});

it("Bia lança que Ana pagou: o app da Ana grava a saída dela, sem trocar o que outro aparelho já gravou", async () => {
  await setGroupExpenseFirestore(conta("bia"), "bia", "g1", "gexp_1", gasto("gexp_1"));
  const ana = conta("ana");
  const [saida] = groupTransactions((await ver("ana"))[0], DEFAULT_CATEGORIES);
  expect(saida).toMatchObject({ type: "expense", amountCents: 3000 });
  // Bia não alcança as finanças da Ana.
  await assertFails(setDoc(doc(conta("bia"), "users/ana/transactions", saida.id), saida));
  const mudanca = { missing: [saida], changed: [], removedIds: [] };
  expect(await syncGroupTransactionsFirestore(ana, "ana", mudanca)).toEqual([]);
  const editada = { ...saida, categoryId: "cat_moradia" };
  await setDoc(doc(ana, "users/ana/transactions", saida.id), editada);
  expect(await syncGroupTransactionsFirestore(ana, "ana", mudanca)).toEqual([editada]);
  expect((await getDoc(doc(ana, "users/ana/transactions", saida.id))).data()).toEqual(editada);
});

it("gasto e saída de quem pagou são gravados e apagados juntos; recusado um, o outro não entra", async () => {
  const ana = conta("ana");
  const grupoComGasto = { ...grupo, expenses: [gasto("gexp_1")] };
  const [saida] = groupTransactions(grupoComGasto, DEFAULT_CATEGORIES);
  const saidas = async () => (await getDocs(collection(ana, "users/ana/transactions"))).size;
  await setGroupExpenseFirestore(ana, "ana", "g1", "gexp_1", gasto("gexp_1"), saida);
  expect(await saidas()).toBe(1);
  await setGroupExpenseFirestore(ana, "ana", "g1", "gexp_1", null, saida);
  expect(await saidas()).toBe(0);
  await fechar();
  await assertFails(setGroupExpenseFirestore(ana, "ana", "g1", "gexp_1", gasto("gexp_1"), saida));
  expect(await saidas()).toBe(0);
});

it("dono edita quem está no grupo; o que a própria pessoa informa vence, e a anotação dele aparece marcada", async () => {
  const visto = async (uid: string, id: string) => (await ver(uid))[0].members.find((m) => m.id === id);
  const anotar = (uid: string, id: string, pixKey: string) => updateGroupMemberFirestore(conta(uid), "g1", id, { name: "Nome", pixKey, extraContact: "+5511988887777" });
  await anotar("ana", "m_dan", "dan@pix.com");
  expect(await visto("ana", "m_dan")).toMatchObject({ name: "Nome", pixKey: "dan@pix.com", extraContact: "+5511988887777" });
  expect((await visto("ana", "m_dan"))?.isPixNoted).toBeUndefined();
  await assertFails(anotar("caio", "m_dan", "golpe@pix.com"));

  // Bia já entrou e não disse o Pix: vale o anotado, com aviso para quem vai pagar e para ela.
  await anotar("ana", "m_bia", "ana@pix.com");
  expect(await visto("caio", "m_bia")).toMatchObject({ pixKey: "ana@pix.com", isPixNoted: true, contact: "bia@teste.com" });
  expect(await visto("bia", "m_bia")).toMatchObject({ notedPix: "ana@pix.com", pixKey: undefined });
  // Ela disse: o dela vence, e o dono não muda mais.
  await setGroupProfileFirestore(conta("bia"), "g1", "m_bia", { pixKey: "bia@pix.com", extraContact: "+5521977776666" });
  await anotar("ana", "m_bia", "ana@pix.com");
  const bia = await visto("caio", "m_bia");
  expect(bia).toMatchObject({ pixKey: "bia@pix.com", extraContact: "+5521977776666" });
  expect(bia?.isPixNoted).toBeUndefined();
});

it("segundo contato é só anotação: não abre o grupo, e cada um só mexe no próprio", async () => {
  await assertSucceeds(setGroupProfileFirestore(conta("bia"), "g1", "m_bia", { extraContact: "eva@teste.com" }));
  expect(await ver("eva")).toEqual([]);
  await assertFails(getDoc(g1(conta("eva"))));
  await assertFails(setGroupProfileFirestore(conta("bia"), "g1", "m_caio", { extraContact: "x@teste.com" }));
  await assertFails(setGroupProfileFirestore(conta("bia"), "g1", "m_bia", { extraContact: "x".repeat(201) }));
});
