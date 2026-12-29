import { cn, formatBRL } from "@/lib/utils";

/** O saldo da pessoa em palavras: a cor só reforça. */
export function BalanceText({ netCents, className }: { netCents: number; className?: string }) {
  return (
    <span className={cn(netCents > 0 ? "text-inflow" : netCents < 0 ? "text-outflow" : "text-muted", className)}>
      {netCents > 0 ? `Te devem ${formatBRL(netCents)}` : netCents < 0 ? `Você deve ${formatBRL(-netCents)}` : "Tudo acertado"}
    </span>
  );
}
