import {
  Banknote, CircleEllipsis, CreditCard, Fuel, GraduationCap, House, ShoppingBasket, Sparkles, Tag, type LucideIcon,
} from "lucide-react";

const ICONS: Record<string, LucideIcon> = {
  cat_salario: Banknote,
  cat_extras: Sparkles,
  cat_cartoes: CreditCard,
  cat_educacao: GraduationCap,
  cat_moradia: House,
  cat_diarias: ShoppingBasket,
  cat_transporte: Fuel,
  cat_outros: CircleEllipsis,
};

/** Categoria criada pela pessoa usa a etiqueta. */
export function CategoryIcon({ categoryId }: { categoryId: string }) {
  const Icon = ICONS[categoryId] ?? Tag;
  return (
    <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface text-ink">
      <Icon className="h-5 w-5" />
    </span>
  );
}
