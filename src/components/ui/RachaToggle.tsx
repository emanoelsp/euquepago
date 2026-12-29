import { cn } from "@/lib/utils";

interface Props {
  label: string;
  isSplit: boolean;
  onChange: (isSplit: boolean) => void;
  className?: string;
}

/** A pergunta do app, sobre o cupom amarelo: "Eu que pago" ou "Vai pro racha". */
export function RachaToggle({ label, isSplit, onChange, className }: Props) {
  return (
    <div role="group" aria-label={label} className={cn("grid grid-cols-2 gap-1 rounded-xl bg-ink p-1", className)}>
      {[
        { label: "Eu que pago", split: false },
        { label: "Vai pro racha", split: true },
      ].map((option) => (
        <button
          key={option.label}
          type="button"
          aria-pressed={isSplit === option.split}
          onClick={() => onChange(option.split)}
          className={cn(
            "min-h-11 rounded-lg text-sm font-bold transition-colors duration-100",
            isSplit === option.split ? "bg-paper text-ink" : "text-white hover:bg-ink-soft"
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
