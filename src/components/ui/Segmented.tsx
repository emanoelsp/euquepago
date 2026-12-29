import { cn } from "@/lib/utils";

interface Option<T extends string> {
  value: T;
  label: string;
  activeClassName?: string;
}

interface Props<T extends string> {
  label: string;
  value: T;
  options: readonly Option<T>[];
  onChange: (value: T) => void;
  className?: string;
}

export function Segmented<T extends string>({ label, value, options, onChange, className }: Props<T>) {
  return (
    <div role="group" aria-label={label} className={cn("flex gap-1 rounded-xl bg-surface p-1", className)}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
          className={cn(
            "min-h-11 flex-1 whitespace-nowrap rounded-lg px-3 text-sm font-semibold transition-colors duration-100",
            value === option.value
              ? cn("bg-ink text-white", option.activeClassName)
              : "text-muted hover:text-ink"
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
