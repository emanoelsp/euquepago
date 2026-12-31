/** Dígitos verificadores de CPF e CNPJ; o CNPJ novo aceita letras, que valem pelo código menos 48. */
function hasCheckDigits(value: string, weights: number[][]): boolean {
  if (/^(.)\1*$/.test(value)) return false;
  return weights.every((list) => {
    const sum = list.reduce((total, weight, i) => total + weight * (value.charCodeAt(i) - 48), 0);
    const digit = sum % 11 < 2 ? 0 : 11 - (sum % 11);
    return digit === Number(value[list.length]);
  });
}
const isCPF = (v: string) => /^\d{11}$/.test(v) && hasCheckDigits(v, [[10, 9, 8, 7, 6, 5, 4, 3, 2], [11, 10, 9, 8, 7, 6, 5, 4, 3, 2]]);
const isCNPJ = (v: string) =>
  /^[0-9A-Z]{12}\d{2}$/.test(v) &&
  hasCheckDigits(v, [[5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2], [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]]);

/** A chave como o Pix a registra. `null` quando não dá para ter certeza do tipo: melhor sem código que para a chave errada. */
export function normalizePixKey(raw: string): string | null {
  const key = raw.trim();
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(key)) return key.length <= 77 ? key.toLowerCase() : null;
  if (/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(key)) return key.toLowerCase();
  if (!/^[\w+().\-/\s]+$/.test(key)) return null;

  const compact = key.replace(/[^0-9a-z]/gi, "").toUpperCase();
  if (key.startsWith("+")) return /^\d{10,15}$/.test(compact) ? `+${compact}` : null;
  if (isCNPJ(compact)) return compact;

  const isMobile = /^[1-9]{2}9\d{8}$/.test(compact);
  // Escrito como CPF e com verificador errado: é CPF digitado errado, nunca celular.
  if (/^\d{3}\.?\d{3}\.?\d{3}-\d{2}$/.test(key)) return isCPF(compact) ? compact : null;
  if (isCPF(compact)) {
    if (!isMobile) return compact;
    // Só números, serve de CPF e de celular: não adivinha.
    return key.includes("(") || /^\d{2}\s/.test(key) ? `+55${compact}` : null;
  }
  if (isMobile) return `+55${compact}`;
  return /^55[1-9]{2}9\d{8}$/.test(compact) ? `+${compact}` : null;
}

const field = (id: string, value: string) => `${id}${String(value.length).padStart(2, "0")}${value}`;
const plain = (text: string, max: number) =>
  text.normalize("NFD").replace(/[^A-Za-z0-9 ]/g, "").trim().slice(0, max).trim();

/** CRC-16/CCITT-FALSE, exigido no fim do código. */
function crc16(text: string): string {
  let crc = 0xffff;
  for (let i = 0; i < text.length; i++) {
    crc ^= text.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

interface PixInput {
  pixKey: string;
  receiverName: string;
  amountCents?: number;
}

/** Pix copia e cola com o valor (BR Code estático do Banco Central). `null` se a chave não é segura de usar. */
export function buildPixCode({ pixKey, receiverName, amountCents }: PixInput): string | null {
  const key = normalizePixKey(pixKey);
  if (!key) return null;
  const body = [
    field("00", "01"),
    field("26", field("00", "br.gov.bcb.pix") + field("01", key)),
    field("52", "0000"),
    field("53", "986"),
    amountCents ? field("54", (amountCents / 100).toFixed(2)) : "",
    field("58", "BR"),
    field("59", plain(receiverName, 25) || "RECEBEDOR"),
    field("60", "BRASILIA"),
    field("62", field("05", "***")),
    "6304",
  ].join("");
  return body + crc16(body);
}

export type PixLink = Required<PixInput> & {
  /** Chave que o dono do grupo anotou e a pessoa ainda não confirmou. */
  isNoted?: boolean;
};

/** A mensagem do WhatsApp não tem botão: o link abre uma página que copia. Depois do #, a chave não chega ao servidor. */
export const buildPixLink = (origin: string, { pixKey, receiverName, amountCents, isNoted }: PixLink) =>
  `${origin}/pix#${new URLSearchParams({ n: receiverName, v: String(amountCents), k: pixKey, ...(isNoted && { a: "1" }) })}`;

/** Qualquer um pode montar um link: só passa o que a página consegue mostrar inteiro. */
export function readPixLink(hash: string): PixLink | null {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  const [pixKey, receiverName, amount] = ["k", "n", "v"].map((name) => params.get(name)?.trim() ?? "");
  if (!pixKey || pixKey.length > 200 || !receiverName || receiverName.length > 120 || !/^[1-9]\d{0,11}$/.test(amount)) return null;
  return { pixKey, receiverName, amountCents: Number(amount), ...(params.has("a") && { isNoted: true }) };
}
