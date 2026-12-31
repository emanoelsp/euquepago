import { formatBRL } from "@/lib/utils";
import type { GroupMember } from "@/types/finance";

/** O que este gasto faz no bolso da própria pessoa, conforme quem pagou. */
export function PayerNote({ payer, amountCents, myShareCents }: { payer: GroupMember; amountCents: number; myShareCents: number }) {
  if (payer.isCurrentUser) {
    return (
      <p className="text-sm">
        <strong className="font-semibold">{formatBRL(amountCents)}</strong> vão pras suas saídas. A parte dos outros volta como entrada
        quando o racha fechar e você confirmar cada pagamento.
      </p>
    );
  }
  return (
    <p className="text-sm">
      Quem pagou foi {payer.name}: nada sai das suas contas agora.
      {myShareCents > 0 && ` Sua parte, ${formatBRL(myShareCents)}, vira saída quando você acertar.`}
    </p>
  );
}
