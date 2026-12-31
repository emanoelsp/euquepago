const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Celular em formato internacional, como o Firebase guarda. Sem `+`, é do Brasil: DDD e nove dígitos. */
export function normalizePhone(raw: string): string | null {
  const digits = raw.replace(/\D/g, "");
  if (raw.trim().startsWith("+") && !digits.startsWith("55")) return /^[1-9]\d{7,14}$/.test(digits) ? `+${digits}` : null;
  const local = digits.length === 13 && digits.startsWith("55") ? digits.slice(2) : digits.replace(/^0/, "");
  return /^[1-9]{2}9\d{8}$/.test(local) ? `+55${local}` : null;
}

/** E-mail ou celular do jeito que identifica a pessoa nos grupos; `null` se não é nenhum dos dois. */
export function normalizeContact(raw: string): string | null {
  const text = raw.trim();
  return text.includes("@") ? (EMAIL.test(text) ? text.toLowerCase() : null) : normalizePhone(text);
}

export const isPhone = (contact: string) => contact.startsWith("+");

export function formatContact(contact: string): string {
  const [, ddd, start, end] = contact.match(/^\+55(\d{2})(\d{5})(\d{4})$/) ?? [];
  return ddd ? `(${ddd}) ${start}-${end}` : contact;
}
