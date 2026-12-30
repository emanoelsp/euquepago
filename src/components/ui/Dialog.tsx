"use client";

import React, { useEffect, useId, useRef } from "react";
import { X } from "lucide-react";

/** Monte só enquanto estiver aberta: o conteúdo começa sempre do zero. */
export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog || dialog.open) return;
    dialog.showModal();
    // O navegador foca o primeiro botão, o de fechar, e o autoFocus do React age antes de a janela abrir.
    dialog.querySelector<HTMLElement>("[data-autofocus]")?.focus();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onMouseDown={(e) => e.target === ref.current && ref.current?.close()}
      className="dialog scroll-pb-24 scroll-pt-16 overflow-y-auto text-left rounded-2xl bg-white p-0 text-ink"
    >
      <header className="sticky top-0 z-10 flex items-center justify-between border-b border-line bg-white py-2 pl-5 pr-2">
        <h2 id={titleId} className="card-title">
          {title}
        </h2>
        <button type="button" onClick={() => ref.current?.close()} className="btn-icon" aria-label="Fechar">
          <X className="h-5 w-5" />
        </button>
      </header>
      <div className="p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">{children}</div>
    </dialog>
  );
}
