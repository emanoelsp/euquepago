import { expect, it } from "vitest";
import { buildPlan, canConfirm, groupNews, groupTransfers, paymentReceiptProblems } from "@/lib/finance/settlement";
import { paymentState } from "@/lib/finance/paymentState";
import { computeGroupSettlement, membersFromNames, splitEquallyCents } from "@/lib/finance/splitwise";
import { fromGroupDoc, toGroupDoc } from "@/lib/storage/groupStore";
import type { GroupPayment, PaymentReading, SplitGroup } from "@/types/finance";

const grupo: SplitGroup = {
  id: "g", name: "Praia", createdAtISO: "2027-01-01T10:00:00Z", status: "open", ownerUid: "u-ana", ownerMemberId: "ana",
  members: [
    { id: "ana", name: "Ana Júlia", hasAccess: true, pixKey: "123.456.789-09" },
    { id: "eu", name: "Você", isCurrentUser: true, hasAccess: true },
    { id: "caio", name: "Caio" },
  ],
  expenses: [{
    id: "hotel", title: "Hotel", amountCents: 9000, dateISO: "2027-01-05", paidByMemberId: "ana", splitMode: "equal",
    shares: splitEquallyCents(9000, ["ana", "eu", "caio"]), byUid: "u-ana",
  }],
};
const devo = { fromMemberId: "eu", toMemberId: "ana", amountCents: 3000 };
const lido: PaymentReading = {
  isPayment: true, isCompleted: true, amountCents: 3000, dateISO: "2027-01-10", recipientName: "ANA JULIA DE SOUZA",
  recipientKey: "", transactionId: "E123", confidence: 0.95,
};
const problemas = (extra: Partial<PaymentReading>, g = grupo) =>
  paymentReceiptProblems({ ...lido, ...extra }, devo, g, "2027-01-12");

it("comprovante que bate não tem pendência", () => {
  expect(problemas({})).toEqual([]);
  expect(problemas({ recipientName: "Empresa X", recipientKey: "12345678909" })).toEqual([]);
});

it.each([
  ["valor diferente", { amountCents: 2999 }, /R\$\s29,99/],
  ["valor ilegível", { amountCents: 0 }, /ler o valor/],
  ["Pix agendado", { isCompleted: false }, /agendado/],
  ["data antes do primeiro gasto", { dateISO: "2027-01-04" }, /período/],
  ["data no futuro", { dateISO: "2027-01-13" }, /período/],
  ["data ilegível", { dateISO: "" }, /ler a data/],
  ["pago a outra pessoa", { recipientName: "Mariana Souza" }, /nome/],
  ["sem código da transação", { transactionId: "" }, /código/],
  ["leitura ruim", { confidence: 0.3 }, /legível/],
  ["foto de outra coisa", { isPayment: false }, /legível/],
])("fica pendente: %s", (_caso, extra, motivo) => {
  const lista = problemas(extra);
  expect(lista).toHaveLength(1);
  expect(lista[0]).toMatch(motivo);
});

it("o mesmo comprovante não paga duas dívidas, mas pode ser reenviado na mesma", () => {
  const com = (p: Partial<GroupPayment>) => ({
    ...grupo, payments: [{ id: "p", ...devo, dateISO: "2027-01-10", transactionId: "E123", status: "pending" as const, ...p }],
  });
  expect(problemas({}, com({ fromMemberId: "caio" }))[0]).toMatch(/já foi usado/);
  expect(problemas({}, com({ status: "paid" }))[0]).toMatch(/já foi usado/);
  expect(problemas({}, com({}))).toEqual([]);
});

it("fechar congela quem paga quem, e só pagamento confirmado abate a dívida", () => {
  const plan = buildPlan(grupo, () => "plan");
  expect(Object.values(plan)).toEqual([devo, { ...devo, fromMemberId: "caio" }]);
  const [id] = Object.keys(plan);
  const pago = { id, ...devo, dateISO: "2027-01-10" };
  const fechado = (status: "paid" | "pending") => ({ ...grupo, plan, payments: [{ ...pago, status }] });
  expect(groupTransfers(fechado("paid")).map((t) => t.payment?.status)).toEqual(["paid", undefined]);
  const saldo = (g: SplitGroup) => computeGroupSettlement(g.members, g.expenses, g.payments).netBalances.eu;
  expect(saldo(fechado("pending"))).toBe(-3000);
  expect(saldo(fechado("paid"))).toBe(0);
});

it("quem recebe confirma; por quem não usa o app, qualquer um", () => {
  expect(canConfirm(grupo, devo)).toBe(false);
  expect(canConfirm(grupo, { ...devo, fromMemberId: "ana", toMemberId: "eu" })).toBe(true);
  expect(canConfirm(grupo, { ...devo, toMemberId: "caio" })).toBe(true);
});

it("avisa só o que outra pessoa fez", () => {
  expect(groupNews([], [{ ...grupo, isInvite: true }], "u-eu")).toBe("Ana Júlia chamou você pro grupo Praia. Veja nos avisos.");
  expect(groupNews([{ ...grupo, isInvite: true }], [grupo], "u-eu")).toBeNull();
  expect(groupNews([], [grupo], "u-ana")).toBeNull();
  const antes = { ...grupo, expenses: [] };
  expect(groupNews([antes], [grupo], "u-eu")).toMatch(/Novo gasto em Praia: Hotel/);
  expect(groupNews([antes], [grupo], "u-ana")).toBeNull();
  expect(groupNews([grupo], [{ ...grupo, plan: {} }], "u-eu")).toMatch(/foi fechado/);
});

it("participante com e-mail vem com o contato para o convite", () => {
  expect(membersFromNames("Ana, Bia@Email.com, a@b")).toEqual([
    { id: "mem_1", name: "Ana" },
    { id: "mem_2", name: "bia", contact: "bia@email.com" },
    { id: "mem_3", name: "a@b" },
  ]);
});

it("pagamento que não é o do plano não quita a linha", () => {
  const payments = [{ id: "p1", ...devo, toMemberId: "caio", dateISO: "2027-01-10" }];
  expect(groupTransfers({ ...grupo, plan: { p1: devo }, payments })[0].payment).toBeUndefined();
});

it("dado quebrado ou de participante que não existe fica de fora do grupo", () => {
  const doc = toGroupDoc(grupo, "u-eu", "Eu");
  const [hotel] = grupo.expenses;
  const lido = fromGroupDoc({
    ...doc,
    members: [...doc.members, null, { id: "x", name: { a: 1 } }],
    expenseById: { hotel, a: null, b: { ...hotel, title: {} }, c: { ...hotel, paidByMemberId: "fantasma" },
      d: { ...hotel, dateISO: "2026-99-99" }, e: { ...hotel, dateISO: "ontem" } },
    paymentById: { a: 1, b: { id: "b", ...devo, toMemberId: "fantasma", dateISO: "2027-01-10" }, c: { id: "c", ...devo, dateISO: "2026-13-01" } },
    profiles: { ana: { pixKey: 7 } },
    plan: { t: devo, ruim: null },
  }, { uid: "u-eu", contacts: [] });
  expect([lido.members.length, lido.expenses.length, lido.payments, Object.keys(lido.plan!)]).toEqual([3, 1, [], ["t"]]);
  expect(lido.members[0].pixKey).toBe("123.456.789-09");
});

it("comprovante que bate fica conferido até quem recebe confirmar, e avisa quem recebe", () => {
  const p: GroupPayment = { id: "p", ...devo, dateISO: "2027-01-10", status: "pending", via: "receipt", byUid: "u-eu" };
  expect([undefined, { ...p, reasons: ["valor"] }, p, { ...p, contested: true }, { ...p, status: "paid" as const }].map(paymentState))
    .toEqual(["unpaid", "review", "checked", "review", "paid"]);
  const com = (pagamento: GroupPayment) => ({ ...grupo, payments: [pagamento] });
  expect(groupNews([com({ ...p, reasons: ["valor"] })], [com(p)], "u-ana")).toMatch(/conferido, falta confirmar/);
  expect(computeGroupSettlement(grupo.members, grupo.expenses, [p]).netBalances.eu).toBe(-3000);
});
