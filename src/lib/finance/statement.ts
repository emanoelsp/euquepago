import type { Bill } from "@/lib/finance/bills";
import { parseBRLInputToCents } from "@/lib/utils";
import type { Category, Transaction } from "@/types/finance";

/** Uma linha do extrato. Negativo saiu da conta, positivo entrou. */
export interface StatementLine {
  id: string;
  title: string;
  amountCents: number;
  dateISO: string;
}

export interface Statement {
  lines: StatementLine[];
  /** Linhas sem data ou valor legível: ficam de fora, e a tela diz quantas foram. */
  skipped: number;
}

type RawLine = Omit<StatementLine, "id">;

/** Banco brasileiro ainda exporta em latin1; UTF-8 inválido denuncia. */
export function decodeStatement(bytes: ArrayBuffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

/** Lê OFX ou CSV. `null` = não parece extrato. */
export function parseStatement(text: string): Statement | null {
  const raw = /<OFX>/i.test(text) ? readOFX(text) : readCSV(text);
  if (!raw) return null;
  // O id sai do conteúdo: o mesmo arquivo, ou outro que repita o período, não lança a linha de novo.
  // Duas compras iguais no mesmo dia se distinguem pela ordem.
  const seen = new Map<string, number>();
  const lines = raw.lines.map((line) => {
    const content = `${line.dateISO}|${line.amountCents}|${line.title.toLowerCase()}`;
    const repeat = (seen.get(content) ?? 0) + 1;
    seen.set(content, repeat);
    return { ...line, id: `tx_ext_${hash(`${content}|${repeat}`)}` };
  });
  return { lines, skipped: raw.skipped };
}

/** cyrb53: 53 bits bastam para distinguir as linhas de uma pessoa, e não há segredo nelas. */
function hash(text: string): string {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    a = Math.imul(a ^ code, 2654435761);
    b = Math.imul(b ^ code, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

const cleanTitle = (text: string) => text.replace(/\s+/g, " ").trim().slice(0, 300);

function toDateISO(year: string, month: string, day: string): string | null {
  const iso = `${year.length === 2 ? `20${year}` : year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
  const time = Date.parse(`${iso}T00:00:00Z`);
  // 31/02 vira 03/03 no Date: só vale se voltar igual.
  return !Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === iso ? iso : null;
}

function parseDate(text: string): string | null {
  const iso = text.match(/^\s*(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return toDateISO(iso[1], iso[2], iso[3]);
  const br = text.match(/^\s*(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})\b/);
  return br ? toDateISO(br[3], br[2], br[1]) : null;
}

/** `null` se não é um número: valor nunca é adivinhado. */
function parseAmount(text: string): number | null {
  const value = text.replace(/R\$|\s|\u00a0/g, "").replace(/\u2212/g, "-");
  const match = value.match(/^(-|\+)?(\()?(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d{1,3}(?:,\d{3})+\.\d{1,2}|\d+(?:[.,]\d{1,2})?)\)?(-|D|C)?$/i);
  if (!match) return null;
  const [, sign, paren, digits, suffix = ""] = match;
  const isAmerican = /,\d{3}.*\.\d{1,2}$/.test(digits);
  const isThousands = /^\d{1,3}(\.\d{3})+$/.test(digits);
  const cents = parseBRLInputToCents(isAmerican ? digits.replace(/,/g, "") : isThousands ? digits.replace(/\./g, "") : digits);
  return sign === "-" || paren || suffix === "-" || suffix.toUpperCase() === "D" ? -cents : cents;
}

function collect(rows: { date: string; amount: number | null; title: string }[]): { lines: RawLine[]; skipped: number } {
  const lines: RawLine[] = [];
  let skipped = 0;
  for (const { date, amount, title } of rows) {
    const dateISO = parseDate(date);
    if (!dateISO || amount === null) skipped++;
    else if (amount !== 0) lines.push({ dateISO, amountCents: amount, title: cleanTitle(title) || "Sem descrição" });
  }
  return { lines, skipped };
}

const ENTITIES: Record<string, string> = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&apos;": "'" };

function readOFX(text: string) {
  // No OFX antigo as etiquetas não fecham: o valor vai até o fim da linha ou a próxima etiqueta.
  const blocks = text.split(/<STMTTRN>/i).slice(1).map((block) => block.split(/<\/STMTTRN>|<\/BANKTRANLIST>/i)[0]);
  const field = (block: string, name: string) =>
    (block.match(new RegExp(`<${name}>([^<\\r\\n]*)`, "i"))?.[1] ?? "").replace(/&\w+;/g, (entity) => ENTITIES[entity] ?? entity).trim();
  return collect(
    blocks.map((block) => {
      const name = field(block, "NAME");
      const memo = field(block, "MEMO");
      return {
        date: field(block, "DTPOSTED").replace(/^(\d{4})(\d{2})(\d{2}).*$/, "$1-$2-$3"),
        amount: parseAmount(field(block, "TRNAMT")),
        title: name && memo && !memo.includes(name) ? `${name} ${memo}` : memo || name,
      };
    })
  );
}

function splitCSV(text: string, separator: string): string[][] {
  const rows: string[][] = [[""]];
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    const row = rows[rows.length - 1];
    if (quoted) {
      if (char !== '"') row[row.length - 1] += char;
      else if (text[i + 1] === '"') row[row.length - 1] += text[++i];
      else quoted = false;
    } else if (char === '"' && row[row.length - 1].trim() === "") {
      row[row.length - 1] = "";
      quoted = true;
    } else if (char === separator) row.push("");
    else if (char === "\n") rows.push([""]);
    else if (char !== "\r") row[row.length - 1] += char;
  }
  return rows;
}

const plain = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f\ufeff]/g, "").toLowerCase().trim();
const HEADERS = {
  date: /^(data|date|dt)\b/,
  title: /^(descricao|historico|lancamento|title|description|estabelecimento|detalhes|memo)\b/,
  amount: /^(valor|amount|quantia)\b/,
  credit: /^(credito|entrada)s?\b/,
  debit: /^(debito|saida)s?\b/,
};

function readCSV(text: string) {
  const separator = [";", "\t", ","].find((sep) => text.split("\n").some((line) => isHeader(line.split(sep).map((c) => plain(c.replace(/"/g, ""))))));
  if (!separator) return null;
  const rows = splitCSV(text, separator);
  // Alguns bancos põem agência, período e saldo antes da tabela.
  const start = rows.findIndex((row) => isHeader(row.map(plain)));
  const header = rows[start].map(plain);
  const at = (pattern: RegExp) => header.findIndex((name) => pattern.test(name));
  const [date, title, amount, credit, debit] = [HEADERS.date, HEADERS.title, HEADERS.amount, HEADERS.credit, HEADERS.debit].map(at);
  // Fatura do Nubank (date,title,amount): ali a compra vem positiva.
  const isInvoice = header[date] === "date" && header[amount] === "amount";
  const magnitude = (value = "") => Math.abs(parseAmount(value) ?? 0);
  const body = rows.slice(start + 1).filter((row) => row.filter((cell) => cell.trim()).length > 1 && !/^saldo\b/.test(plain(row[title] ?? "")));
  return collect(
    body.map((row) => {
      const value = amount >= 0 ? parseAmount(row[amount] ?? "") : magnitude(row[credit]) - magnitude(row[debit]) || null;
      return { date: row[date] ?? "", amount: value !== null && isInvoice ? -value : value, title: row[title] ?? "" };
    })
  );
}

function isHeader(cells: string[]): boolean {
  const has = (pattern: RegExp) => cells.some((cell) => pattern.test(cell));
  return has(HEADERS.date) && has(HEADERS.title) && (has(HEADERS.amount) || (has(HEADERS.credit) && has(HEADERS.debit)));
}

/** O que fazer com cada linha: lançar, dar baixa numa conta que já estava anotada, ou nada. */
export type ImportItem = StatementLine & { categoryId: string } & (
    | { kind: "new" }
    | { kind: "settle"; bill: Bill }
    | { kind: "repeated" }
  );

const DAY_MS = 86_400_000;
const daysApart = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / DAY_MS;

// Só palavras que não deixam dúvida; o resto a pessoa escolhe, e da próxima vez o app repete a escolha.
const KEYWORDS: [RegExp, string][] = [
  [/\b(mercado|supermercado|padaria|ifood|restaurante|farmacia|drogaria|lanchonete|acougue|hortifruti)\b/, "cat_diarias"],
  [/\b(posto|combustivel|uber|99app|99 ?pop|estacionamento|pedagio|metro|sem parar)\b/, "cat_transporte"],
  [/\b(aluguel|condominio|energia|enel|cemig|copel|celesc|sabesp|sanepar|internet|telefonica|iptu)\b/, "cat_moradia"],
  [/\b(escola|colegio|faculdade|universidade|creche|curso)\b/, "cat_educacao"],
  [/\b(salario|proventos)\b/, "cat_salario"],
];

/** Compara o extrato com o que já está no app. `bills` são as contas pendentes, com a fatura somada. */
export function planImport(lines: StatementLine[], transactions: Transaction[], bills: Bill[], categories: Category[]): ImportItem[] {
  const known = new Set(transactions.map((t) => t.id));
  const learned = new Map(transactions.map((t) => [`${t.type}|${plain(t.title)}`, t.categoryId]));
  // Cada lançamento do app só pode corresponder a uma linha.
  const paid = transactions.filter((t) => (t.status === "paid" || t.cardId) && !t.id.startsWith("tx_ext_"));
  const open = [...bills];
  const take = <T,>(list: T[], matches: (item: T) => boolean) => {
    const index = list.findIndex(matches);
    return index < 0 ? undefined : list.splice(index, 1)[0];
  };

  return lines.map((line): ImportItem => {
    const type = line.amountCents > 0 ? "income" : "expense";
    const cents = Math.abs(line.amountCents);
    const fits = categories.filter((c) => c.type === type || c.type === "both");
    const guess = [learned.get(`${type}|${plain(line.title)}`), KEYWORDS.find(([words]) => words.test(plain(line.title)))?.[1], type === "income" ? "cat_extras" : "cat_outros"];
    const categoryId = guess.find((id) => fits.some((c) => c.id === id)) ?? fits[0]?.id ?? "cat_outros";
    const base = { ...line, categoryId };

    if (known.has(line.id)) return { ...base, kind: "repeated" };
    if (take(paid, (t) => t.type === type && t.amountCents === cents && daysApart(t.purchaseDateISO ?? t.dateISO, line.dateISO) <= 2)) {
      return { ...base, kind: "repeated" };
    }
    const bill = take(open, (b) => b.type === type && b.amountCents === cents && daysApart(b.dateISO, line.dateISO) <= 10);
    return bill ? { ...base, kind: "settle", bill } : { ...base, kind: "new" };
  });
}
