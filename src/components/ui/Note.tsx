import React from "react";
import { cn } from "@/lib/utils";

/** O papel da nota: branco nas telas, amarelo onde se digita ou se paga. A borda de baixo é rasgada. */
export function Note({ className, children, ...props }: React.HTMLAttributes<HTMLElement>) {
  return (
    <section {...props} className="note-shadow flex min-w-0 flex-col">
      <div className={cn("receipt flex flex-1 flex-col bg-white px-5 pb-9 pt-5 sm:px-7 sm:pb-11 sm:pt-7", className)}>{children}</div>
    </section>
  );
}

/** Nome de um lado, valor do outro. Use dentro de `<dl>`. */
export function NoteLine({ label, value, detail, className }: { label: string; value: string; detail?: React.ReactNode; className?: string }) {
  return (
    <div className="grid grid-cols-[1fr_auto] gap-x-4 py-1">
      <dt>{label}</dt>
      <dd className={cn("font-semibold", className)}>{value}</dd>
      {detail && <dd className="col-span-2 text-sm text-muted">{detail}</dd>}
    </div>
  );
}

/** O resultado da nota, depois da linha tracejada. */
export function NoteTotal({ label, value, className }: { label: string; value: string; className?: string }) {
  return (
    <div className="mt-auto pt-3">
      <dt className="border-t-2 border-dashed border-ink/40 pt-3 font-semibold">{label}</dt>
      <dd key={value} className={cn("receipt-total display mt-1",
          value.length <= 11 ? "text-5xl min-[360px]:text-6xl" : value.length <= 12 ? "text-5xl min-[400px]:text-6xl" : "text-4xl min-[380px]:text-5xl",
          className)}>
        {value}
      </dd>
    </div>
  );
}
