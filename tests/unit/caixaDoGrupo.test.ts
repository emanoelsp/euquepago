import { expect, it } from "vitest";
import { groupTransactions, isManagedByGroup, syncGroupTransactions } from "@/lib/finance/groupLedger";
import { EMPTY_PERSON, personExtra, personProblem, personToMember } from "@/lib/person";
import { DEFAULT_CATEGORIES } from "@/lib/storage/seed";
import type { GroupExpense, GroupPayment, SplitGroup, Transaction } from "@/types/finance";

const gasto = (id: string, amountCents: number, paidByMemberId: string, byUid?: string): GroupExpense => ({
  id, title: id, amountCents, dateISO: "2027-01-10", paidByMemberId, splitMode: "equal", byUid,
  shares: [{ memberId: "eu", amountCents: amountCents / 2 }, { memberId: "vic", amountCents: amountCents / 2 }],
});
const acerto = (id: string, fromMemberId: string, toMemberId: string, extra: Partial<GroupPayment> = {}): GroupPayment => ({
  id, fromMemberId, toMemberId, amountCents: 5000, dateISO: "2027-02-01", status: "paid", ...extra,
});
const grupo = (extra: Partial<SplitGroup>): SplitGroup => ({
  id: "g", name: "Casa", createdAtISO: "", status: "open", expenses: [], ...extra,
  members: [{ id: "eu", name: "Você", isCurrentUser: true }, { id: "vic", name: "Victoria" }],
});
const resumo = (g: SplitGroup) => groupTransactions(g, DEFAULT_CATEGORIES).map((t) => [t.type, t.amountCents, t.dateISO]);
const sync = (g: SplitGroup[], t: Transaction[] = []) => syncGroupTransactions(g, t, DEFAULT_CATEGORIES);

it("o que eu paguei vai inteiro pras minhas saídas, não importa quem lançou; o que ela pagou não vai", () => {
  const g = grupo({ expenses: [gasto("gexp_1", 10000, "eu", "eu"), gasto("gexp_2", 6000, "eu", "victoria"), gasto("gexp_3", 8000, "vic")] });
  expect(resumo(g)).toEqual([["expense", 10000, "2027-01-10"], ["expense", 6000, "2027-01-10"]]);
  expect(groupTransactions({ ...g, isInvite: true }, DEFAULT_CATEGORIES)).toEqual([]);
});

it("a parte dela só vira entrada com o racha fechado e o pagamento confirmado", () => {
  const plan = { plan_1: { fromMemberId: "vic", toMemberId: "eu", amountCents: 5000 } };
  const pendente = acerto("plan_1", "vic", "eu", { status: "pending" });
  expect(resumo(grupo({ plan }))).toEqual([]);
  expect(resumo(grupo({ plan, payments: [pendente] }))).toEqual([]);
  expect(resumo(grupo({ plan, payments: [acerto("plan_1", "vic", "eu")] }))).toEqual([["income", 5000, "2027-02-01"]]);
  // Marcado com o racha ainda aberto: espera fechar.
  expect(resumo(grupo({ payments: [acerto("pay_1", "vic", "eu")] }))).toEqual([]);
  expect(resumo(grupo({ plan, payments: [acerto("pay_1", "vic", "eu")] }))).toHaveLength(1);
  // Reabrir não tira o que já foi pago pelo plano.
  expect(resumo(grupo({ payments: [acerto("plan_1", "vic", "eu")] }))).toHaveLength(1);
  // Do lado de quem deve, o mesmo acerto é saída; entre outras pessoas, nada.
  expect(resumo(grupo({ plan, payments: [acerto("plan_1", "eu", "vic")] }))).toEqual([["expense", 5000, "2027-02-01"]]);
  expect(resumo(grupo({ plan, payments: [acerto("plan_1", "vic", "caio")] }))).toEqual([]);
});

it("acompanha o grupo uma vez só: cria, não repete, corrige e tira", () => {
  const g = grupo({ expenses: [gasto("gexp_1", 10000, "eu")] });
  const { missing } = sync([g]);
  expect(missing).toHaveLength(1);
  const vazio = { missing: [], changed: [], removedIds: [] };
  expect(sync([g], missing)).toEqual(vazio);
  // A categoria e a observação são da pessoa.
  const editado = { ...missing[0], categoryId: "cat_moradia", notes: "aluguel" };
  expect(sync([g], [editado])).toEqual(vazio);
  // Regra antiga gravava só a parte: passa a valer o total.
  expect(sync([g], [{ ...editado, amountCents: 5000 }]).changed).toEqual([editado]);
  expect(sync([{ ...g, expenses: [] }], missing).removedIds).toEqual(["tx_gexp_1"]);
  // Grupo que sumiu da lista: o dinheiro já saiu do bolso, fica.
  expect(sync([], missing)).toEqual(vazio);
});

it("id repetido no grupo não faz a gravação repetir sem fim, e id fora do padrão não entra", () => {
  const g = grupo({ expenses: [gasto("gexp_1", 10000, "eu"), gasto("gexp_1", 4000, "eu"), gasto("solto", 100, "eu")] });
  const { missing } = sync([g]);
  expect(missing.map((t) => t.id)).toEqual(["tx_gexp_1"]);
  expect(sync([g], missing)).toEqual({ missing: [], changed: [], removedIds: [] });
});

it("não mexe no que não veio do grupo, nem confia em id ou valor estranho", () => {
  const g = grupo({ expenses: [gasto("gexp_1", 10000, "eu")] });
  const [saida] = sync([g]).missing;
  const minha = { ...saida, amountCents: 5, groupExpenseRef: undefined };
  const manual = { ...saida, id: "tx_abc" };
  expect(sync([g], [minha])).toEqual({ missing: [], changed: [], removedIds: [] });
  expect(sync([{ ...g, expenses: [] }], [minha, manual]).removedIds).toEqual([]);
  expect(groupTransactions(grupo({ expenses: [gasto("a/b", 100, "eu"), gasto("gexp_0", 0, "eu"), gasto("x".repeat(500), 100, "eu")] }), [])).toEqual([]);
  expect([isManagedByGroup(saida, [g]), isManagedByGroup(saida, []), isManagedByGroup(manual, [g])]).toEqual([true, false, false]);
});

it("pessoa do grupo: o Pix é o contato, outra chave ou nada", () => {
  const vic = { ...EMPTY_PERSON, name: " Victoria ", contactText: "11 98888-7777" };
  expect(personToMember({ ...vic, isPixContact: true, pixText: "velha" }, "m")).toEqual({ id: "m", name: "Victoria", contact: "+5511988887777", pixKey: "+5511988887777" });
  expect(personToMember({ ...vic, pixText: "vic@pix.com" }, "m").pixKey).toBe("vic@pix.com");
  expect(personToMember(vic, "m").pixKey).toBeUndefined();
  // Marcou "o Pix é este" e apagou o contato: não sobra chave inventada.
  expect(personToMember({ ...vic, contactText: "", isPixContact: true }, "m").pixKey).toBeUndefined();
  expect(personProblem(vic, [], [])).toBeNull();
  expect(personProblem({ ...vic, contactText: "123" }, [], [])).toMatch(/Confira/);
  expect(personProblem(vic, ["+5511988887777"], [])).toMatch(/seu/);
  expect(personProblem(vic, [], ["+5511988887777"])).toMatch(/já está/);
  expect(personExtra({ ...vic, extraText: "Vic@Email.com" })).toBe("vic@email.com");
  expect(personExtra({ ...vic, contactText: "vic@email.com", extraText: "11 98888-7777" })).toBe("+5511988887777");
  // Dois celulares não: o segundo contato é do outro tipo.
  expect(personProblem({ ...vic, extraText: "11 97777-6666" }, [], [])).toBe("Confira o e-mail.");
  expect(personProblem(EMPTY_PERSON, [], [])).toBe("Ponha o nome.");
});
