import { ChevronLeft, ChevronRight } from "lucide-react";
import { formatMonthLabel, getCurrentMonthKey, shiftMonthKey } from "@/lib/utils";

interface Props {
  monthKey: string;
  onChange: (monthKey: string) => void;
  /** `false` quando a tela já tem outro título. */
  isTitle?: boolean;
}

/** O mês manda na da tela: tudo abaixo dele muda junto. */
export function MonthSwitcher({ monthKey, onChange, isTitle = true }: Props) {
  const Label = isTitle ? "h1" : "p";
  const label = formatMonthLabel(monthKey);
  const currentMonth = getCurrentMonthKey();
  return (
    <div className="flex items-center gap-1">
      <button onClick={() => onChange(shiftMonthKey(monthKey, -1))} className="btn-icon -ml-3" aria-label="Mês anterior">
        <ChevronLeft className="h-5 w-5" />
      </button>
      <Label className={isTitle ? "page-title" : "whitespace-nowrap font-semibold min-[360px]:text-lg"} aria-live="polite">
        {label.charAt(0).toUpperCase() + label.slice(1)}
      </Label>
      <button onClick={() => onChange(shiftMonthKey(monthKey, 1))} className="btn-icon" aria-label="Próximo mês">
        <ChevronRight className="h-5 w-5" />
      </button>
      {monthKey !== currentMonth && (
        <button onClick={() => onChange(currentMonth)} className="btn px-3 text-brand hover:bg-brand-tint">
          Hoje
        </button>
      )}
    </div>
  );
}
