import React from "react";
import { cn } from "@/lib/utils";

interface Props {
  title: string;
  /** Uma linha curta no canhoto. */
  detail: string;
  /** Nota rasgada em duas: a conta que se divide. */
  torn?: boolean;
  onClick: () => void;
}

/** Botão grande em forma de cupom: título em cima, canhoto embaixo. */
export function TicketButton({ title, detail, torn = false, onClick }: Props) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="ticket flex min-h-60 w-full rounded-sm text-left text-ink sm:min-h-72 xl:min-h-[26rem]"
    >
      <span className="note-shadow flex w-full flex-col self-stretch">
        <span className={cn("flex flex-1 bg-paper p-4 sm:p-7", torn && "receipt pb-7 sm:pb-9")}>
          <span className="display max-w-[6ch] text-4xl min-[360px]:text-5xl sm:text-7xl">{title}</span>
        </span>
        <span
          className={cn(
            "block bg-paper px-4 pb-7 pt-4 text-sm font-semibold sm:px-7 sm:pb-9 sm:text-base",
            torn ? "receipt-torn -mt-1 pt-7 sm:pt-9" : "receipt"
          )}
        >
          {!torn && <span className="mb-4 block border-t-2 border-dashed border-ink/40" />}
          {detail}
        </span>
      </span>
    </button>
  );
}
