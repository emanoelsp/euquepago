"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { FileUp } from "lucide-react";
import { Note, NoteTotal } from "@/components/ui/Note";
import { useFinance } from "@/context/FinanceContext";
import { unpaidBills } from "@/lib/finance/bills";
import { decodeStatement, parseStatement, planImport, type ImportItem, type Statement } from "@/lib/finance/statement";
import { cn, formatBRL, formatDateBR } from "@/lib/utils";

const MAX_BYTES = 3_000_000;
const MAX_LINES = 2000;

/** Escolher o arquivo, olhar a nota, lançar. O arquivo é lido no aparelho e não é enviado. */
export default function ImportarPage() {
  const { transactions, cards, categories, importStatement } = useFinance();
  const router = useRouter();
  const [statement, setStatement] = useState<Statement | null>(null);
  const [isSwapped, setIsSwapped] = useState(false);
  const [offIds, setOffIds] = useState<Set<string>>(new Set());
  const [chosen, setChosen] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  const items = useMemo(() => {
    if (!statement) return [];
    const lines = isSwapped ? statement.lines.map((l) => ({ ...l, amountCents: -l.amountCents })) : statement.lines;
    return planImport(lines, transactions, unpaidBills(transactions, cards), categories).sort((a, b) => b.dateISO.localeCompare(a.dateISO));
  }, [statement, isSwapped, transactions, cards, categories]);
  const fresh = items.filter((item) => item.kind !== "repeated");
  const selected = fresh.filter((item) => !offIds.has(item.id));
  const repeated = items.length - fresh.length;
  const totalCents = selected.reduce((sum, item) => sum + item.amountCents, 0);

  const open = async (file?: File) => {
    if (!file) return;
    setError(null);
    if (file.size > MAX_BYTES) return setError("Arquivo grande demais. Baixe um período menor no banco.");
    try {
      const read = parseStatement(decodeStatement(await file.arrayBuffer()));
      if (!read || read.lines.length === 0) return setError("Não achei lançamentos aqui. No app do banco, exporte o extrato em OFX ou CSV.");
      if (read.lines.length > MAX_LINES) return setError(`São ${read.lines.length} linhas, e o limite é ${MAX_LINES}. Baixe um período menor.`);
      setStatement(read);
    } catch (err) {
      console.error("Erro ao ler o extrato:", err);
      setError("Não deu pra abrir o arquivo. Tente baixar de novo no banco.");
    }
  };

  if (!statement) {
    return (
      <div className="mx-auto max-w-xl space-y-4">
        <Note className="items-start bg-paper">
          <h1 className="display text-5xl sm:text-6xl">Traga o extrato do banco</h1>
          <p className="mt-3 text-pretty">No app do banco, exporte em OFX ou CSV. O arquivo é lido aqui no seu aparelho.</p>
          <label className="btn mt-6 min-h-14 cursor-pointer bg-ink px-7 text-base text-white focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-brand hover:bg-ink-soft">
            <FileUp className="h-5 w-5" /> Escolher arquivo
            {/* Sem `accept`: o celular esconde OFX quando o tipo é restrito. */}
            <input
              type="file"
              className="sr-only"
              onChange={(e) => {
                void open(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
        </Note>
        {error && (
          <p role="alert" className="rounded-xl bg-outflow-tint px-4 py-3 font-medium text-outflow">
            {error}
          </p>
        )}
      </div>
    );
  }

  const toggle = (id: string) =>
    setOffIds((ids) => {
      const next = new Set(ids);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  const leftOut = [
    repeated > 0 && `${repeated} já ${repeated === 1 ? "estava" : "estavam"} no app`,
    statement.skipped > 0 && `${statement.skipped} sem data ou valor legível`,
  ].filter(Boolean);

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Note aria-labelledby="import-title">
        <h1 id="import-title" className="card-title">
          {fresh.length === 0 ? "Tudo já estava lançado" : `${fresh.length} ${fresh.length === 1 ? "lançamento novo" : "lançamentos novos"}`}
        </h1>
        {leftOut.length > 0 && <p className="mt-1 text-sm text-muted">Fora da lista: {leftOut.join(" e ")}.</p>}
        {fresh.length > 0 && (
          <>
            <ul className="mt-2 divide-y divide-dashed divide-ink/25">
              {fresh.map((item) => (
                <ImportRow
                  key={item.id}
                  item={item}
                  isOn={!offIds.has(item.id)}
                  onToggle={() => toggle(item.id)}
                  categoryId={chosen[item.id] ?? item.categoryId}
                  onCategory={(categoryId) => setChosen((all) => ({ ...all, [item.id]: categoryId }))}
                />
              ))}
            </ul>
            <dl>
              <NoteTotal label={totalCents < 0 ? "Saiu mais do que entrou" : "Entrou mais do que saiu"} value={formatBRL(Math.abs(totalCents))} />
            </dl>
            <button
              onClick={() => {
                setIsSwapped((v) => !v);
                setChosen({});
              }}
              className="mt-2 min-h-11 self-start text-sm font-semibold text-brand underline-offset-4 hover:underline"
            >
              Entradas e saídas trocadas? Inverter
            </button>
          </>
        )}
      </Note>
      <div className="sticky bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-20 flex gap-2 md:bottom-6">
        {fresh.length > 0 && (
          <button
            disabled={selected.length === 0}
            onClick={() => {
              importStatement(selected.map((item) => ({ ...item, categoryId: chosen[item.id] ?? item.categoryId })));
              router.push("/lancamentos");
            }}
            className="btn-primary min-h-14 flex-1 text-base shadow-lg"
          >
            Lançar {selected.length}
          </button>
        )}
        <button onClick={() => setStatement(null)} className="btn-quiet min-h-14">
          Outro arquivo
        </button>
      </div>
    </div>
  );
}

function ImportRow({
  item,
  isOn,
  onToggle,
  categoryId,
  onCategory,
}: {
  item: ImportItem;
  isOn: boolean;
  onToggle: () => void;
  categoryId: string;
  onCategory: (categoryId: string) => void;
}) {
  const { categories } = useFinance();
  const isIncome = item.amountCents > 0;
  const options = categories.filter((c) => c.type === "both" || c.type === (isIncome ? "income" : "expense"));
  return (
    <li className={cn("py-2.5", !isOn && "opacity-60")}>
      <label className="flex min-h-11 cursor-pointer items-center gap-3">
        <input type="checkbox" checked={isOn} onChange={onToggle} className="h-5 w-5 shrink-0 accent-brand" />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{item.title}</span>
          <span className="block text-sm text-muted">{formatDateBR(item.dateISO)}</span>
        </span>
        <span className={cn("shrink-0 font-semibold", isIncome && "text-inflow")}>
          {isIncome ? "+ " : "− "}
          {formatBRL(Math.abs(item.amountCents))}
        </span>
      </label>
      <div className="pl-8">
        {item.kind === "settle" ? (
          <p className="chip bg-inflow-tint text-inflow">
            Marca {item.bill.title} como {isIncome ? "recebida" : "paga"}
          </p>
        ) : (
          <select aria-label={`Categoria de ${item.title}`} value={categoryId} onChange={(e) => onCategory(e.target.value)} className="field max-w-xs text-sm">
            {options.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        )}
      </div>
    </li>
  );
}
