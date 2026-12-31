import type { Bill } from "@/lib/finance/bills";
import { APP_NAME } from "@/lib/brand";
import { formatBRL } from "@/lib/utils";

const escape = (text: string) => text.replace(/[\\;,]/g, (char) => `\\${char}`).replace(/\r?\n/g, "\\n");

/** O padrão limita a linha a 75 bytes; a continuação começa com espaço. */
function fold(line: string): string {
  let out = "";
  let size = 0;
  for (const char of line) {
    const bytes = new TextEncoder().encode(char).length;
    if (size + bytes > 73) {
      out += "\r\n ";
      size = 1;
    }
    out += char;
    size += bytes;
  }
  return out;
}

/** Agenda com um lembrete às 9h de cada vencimento: é o celular que avisa, com o app fechado. */
export function buildBillsCalendar(bills: Bill[], now = new Date()): string {
  const stamp = now.toISOString().replace(/[-:]|\.\d+/g, "");
  const events = bills.flatMap((bill) => {
    const day = bill.dateISO.replace(/-/g, "");
    const title = `Pagar ${bill.title}, ${formatBRL(bill.amountCents).replace(/\u00a0/g, " ")}`;
    return [
      "BEGIN:VEVENT",
      // O mesmo id a cada vez: baixar de novo atualiza em vez de duplicar.
      `UID:${escape(bill.id)}-${day}@euquepago`,
      `DTSTAMP:${stamp}`,
      // Sem fuso, vale a hora do aparelho.
      `DTSTART:${day}T090000`,
      "DURATION:PT15M",
      `SUMMARY:${escape(title)}`,
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      `DESCRIPTION:${escape(title)}`,
      "TRIGGER:PT0M",
      "END:VALARM",
      "END:VEVENT",
    ];
  });
  return ["BEGIN:VCALENDAR", "VERSION:2.0", `PRODID:-//${APP_NAME}//PT-BR`, "CALSCALE:GREGORIAN", ...events, "END:VCALENDAR", ""]
    .map(fold)
    .join("\r\n");
}
