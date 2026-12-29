import React from "react";
import { cn } from "@/lib/utils";

/** Um número de destaque. Use dentro de `<dl className="figures">`. */
export function Figure({
  label,
  value,
  className,
  children,
}: {
  label: string;
  value: string;
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <div>
      <dt className="text-sm text-muted">{label}</dt>
      <dd className={cn("display mt-1 text-[1.7rem] sm:text-4xl", className)}>{value}</dd>
      {children && <dd className="mt-0.5 text-sm text-muted">{children}</dd>}
    </div>
  );
}
