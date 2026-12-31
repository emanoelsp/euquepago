import { expect, it } from "vitest";
import { buildBillsCalendar } from "@/lib/finance/calendar";
import type { Bill } from "@/lib/finance/bills";
import { decodeStatement, parseStatement, planImport } from "@/lib/finance/statement";
import { DEFAULT_CATEGORIES } from "@/lib/storage/seed";
import type { Transaction } from "@/types/finance";

const resumo = (text: string) => parseStatement(text)?.lines.map((l) => [l.dateISO, l.amountCents, l.title]);
const tx = (extra: Partial<Transaction>): Transaction => ({
  id: "t1", type: "expense", nature: "variable", title: "Mercado Sol", amountCents: 4590, dateISO: "2026-12-10",
  competenceMonth: "2026-12", status: "paid", categoryId: "cat_diarias", createdAtISO: "", ...extra,
});

it("OFX: etiqueta sem fechar, etiqueta fechada e fuso na data", () => {
  const ofx = `OFXHEADER:100
<OFX><BANKTRANLIST>
<STMTTRN>
<TRNTYPE>DEBIT
<DTPOSTED>20261210120000[-3:BRT]
<TRNAMT>-45.90
<FITID>1
<MEMO>MERCADO SOL &amp; CIA
</STMTTRN>
<STMTTRN><TRNTYPE>CREDIT</TRNTYPE><DTPOSTED>20261205</DTPOSTED><TRNAMT>5200,00</TRNAMT><NAME>SALARIO</NAME></STMTTRN>
<STMTTRN><DTPOSTED>20261299<TRNAMT>-1.00<MEMO>data ruim</STMTTRN>
<STMTTRN><DTPOSTED>20261206<TRNAMT>abc<MEMO>valor ruim</STMTTRN>
</BANKTRANLIST></OFX>`;
  expect(resumo(ofx)).toEqual([["2026-12-10", -4590, "MERCADO SOL & CIA"], ["2026-12-05", 520000, "SALARIO"]]);
  expect(parseStatement(ofx)?.skipped).toBe(2);
});

it("CSV dos bancos: conta, fatura com compra positiva, colunas separadas e cabeçalho antes da tabela", () => {
  expect(resumo("Data,Valor,Identificador,Descrição\n10/12/2026,-45.90,abc,Compra no débito\n11/12/2026,100.00,def,Pix recebido")).toEqual([
    ["2026-12-10", -4590, "Compra no débito"], ["2026-12-11", 10000, "Pix recebido"],
  ]);
  expect(resumo('date,title,amount\n2026-12-10,"Loja, a boa",1234.56\n2026-12-11,Estorno,-10')).toEqual([
    ["2026-12-10", -123456, "Loja, a boa"], ["2026-12-11", 1000, "Estorno"],
  ]);
  expect(resumo("Extrato\nConta;123\n\nData Lançamento;Histórico;Valor;Saldo\n10/12/2026;SALDO DO DIA;0,00;10,00\n10/12/26;Aluguel;-1.450,00;5,00")).toEqual([
    ["2026-12-10", -145000, "Aluguel"],
  ]);
  expect(resumo("Data;Descrição;Crédito;Débito\n10/12/2026;Luz;;180,00\n11/12/2026;Pix;50,00;")).toEqual([
    ["2026-12-10", -18000, "Luz"], ["2026-12-11", 5000, "Pix"],
  ]);
});

it("valor ou data que não dá para ler fica de fora; arquivo que não é extrato é recusado", () => {
  expect(parseStatement("Data;Descrição;Valor\n31/02/2026;A;10,00\n10/12/2026;B;dez\n10/12/2026;C;1.234")).toMatchObject({
    skipped: 2, lines: [{ amountCents: 123400 }],
  });
  expect(parseStatement("nome;idade\nAna;30")).toBeNull();
  expect(decodeStatement(new Uint8Array([0x43, 0x61, 0x66, 0xe9]).buffer)).toBe("Café");
});

it("mesmo arquivo de novo não repete, e duas compras iguais no dia são duas", () => {
  const csv = "Data;Descrição;Valor\n10/12/2026;Café;-5,00\n10/12/2026;Café;-5,00";
  const [a, b] = parseStatement(csv)!.lines;
  expect(a.id).not.toBe(b.id);
  const lancados = [a, b].map(({ id }) => tx({ id, title: "Café da firma", amountCents: 500 }));
  expect(planImport(parseStatement(csv)!.lines, lancados, [], DEFAULT_CATEGORIES).map((i) => i.kind)).toEqual(["repeated", "repeated"]);
});

it("reconhece o que já foi lançado à mão, dá baixa em conta pendente e aprende a categoria", () => {
  const luz: Bill = { id: "luz", title: "Conta de luz", type: "expense", amountCents: 18000, dateISO: "2026-12-18", status: "pending", transactions: [], isInvoice: false };
  const { lines } = parseStatement(
    "Data;Descrição;Valor\n11/12/2026;MERC SOL;-45,90\n11/12/2026;MERC SOL;-45,90\n17/12/2026;ENEL;-180,00\n20/12/2026;Pet da Rua;-30,00\n21/12/2026;Posto Azul;-90,00\n22/12/2026;Pix;45,90"
  )!;
  const antes = [tx({}), tx({ id: "t2", title: "PET DA RUA", amountCents: 1, dateISO: "2026-11-01", categoryId: "cat_moradia" })];
  expect(planImport(lines, antes, [luz], DEFAULT_CATEGORIES).map((i) => [i.kind, i.categoryId])).toEqual([
    ["repeated", "cat_outros"], ["new", "cat_outros"], ["settle", "cat_moradia"], ["new", "cat_moradia"], ["new", "cat_transporte"], ["new", "cat_extras"],
  ]);
});

it("agenda: lembrete às 9h, texto escapado, linhas curtas e id que não muda", () => {
  const bill: Bill = { id: "luz", title: "Luz, água; e " + "ção".repeat(30), type: "expense", amountCents: 18000, dateISO: "2026-12-18", status: "pending", transactions: [], isInvoice: false };
  const ics = buildBillsCalendar([bill], new Date("2026-12-01T10:00:00Z"));
  expect(ics).toContain("DTSTART:20261218T090000\r\n");
  expect(ics).toContain("UID:luz-20261218@euquepago");
  expect(ics).toContain("SUMMARY:Pagar Luz\\, água\\; e ");
  expect(ics.split("\r\n").every((line) => new TextEncoder().encode(line).length <= 75)).toBe(true);
});
