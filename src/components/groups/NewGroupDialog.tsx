"use client";

import React, { useState } from "react";
import { Plus, X } from "lucide-react";
import { PersonFields } from "@/components/groups/PersonFields";
import { Avatar } from "@/components/ui/Avatar";
import { Dialog } from "@/components/ui/Dialog";
import { useFinance } from "@/context/FinanceContext";
import { formatContact } from "@/lib/contact";
import { EMPTY_PERSON, isBlankPerson, personProblem, personToMember } from "@/lib/person";
import { generateId } from "@/lib/utils";
import type { GroupMember } from "@/types/finance";

export function NewGroupDialog({ onClose, onCreated }: { onClose: () => void; onCreated: (groupId: string) => void }) {
  const { user, myContacts, createGroup } = useFinance();
  const [name, setName] = useState("");
  const [people, setPeople] = useState<GroupMember[]>([]);
  const [person, setPerson] = useState(EMPTY_PERSON);
  const [error, setError] = useState<string | null>(null);

  /** Quem está escrito na tela entra na lista. `null` = falta corrigir algo. */
  const withCurrent = () => {
    if (isBlankPerson(person)) return people;
    const problem = personProblem(person, myContacts, people.map((m) => m.contact));
    setError(problem);
    return problem ? null : [...people, personToMember(person, generateId("mem"))];
  };

  const addAnother = () => {
    const next = withCurrent();
    if (!next) return;
    setPeople(next);
    setPerson(EMPTY_PERSON);
    document.getElementById("person-name")?.focus();
  };

  const create = (e: React.FormEvent) => {
    e.preventDefault();
    const members = withCurrent();
    if (!name.trim() || !members) return;
    const id = generateId("grp");
    createGroup({
      id,
      name: name.trim(),
      createdAtISO: new Date().toISOString(),
      status: "open",
      members: [{ id: "mem_eu", name: "Você", isCurrentUser: true }, ...members],
      expenses: [],
    });
    onCreated(id);
  };

  return (
    <Dialog title="Novo grupo" onClose={onClose}>
      <form onSubmit={create} className="space-y-4">
        <div>
          <label htmlFor="group-name" className="label">
            Nome do grupo
          </label>
          <input id="group-name" required maxLength={120} placeholder="Viagem pra serra" value={name} onChange={(e) => setName(e.target.value)} className="field" />
        </div>
        <fieldset className="min-w-0 border-t border-dashed border-ink/30 pt-4">
          <legend className="sr-only">Quem participa, além de você</legend>
          <p className="font-semibold">Quem divide com você</p>
          {people.length > 0 && (
            <ul className="mt-2 divide-y divide-line">
              {people.map((m) => (
                <li key={m.id} className="flex items-center gap-3 py-2">
                  <Avatar name={m.name} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{m.name}</p>
                    {(m.contact || m.pixKey) && (
                      <p className="truncate text-sm text-muted">{m.contact ? formatContact(m.contact) : `Pix ${m.pixKey}`}</p>
                    )}
                  </div>
                  <button type="button" onClick={() => setPeople(people.filter((p) => p !== m))} aria-label={`Tirar ${m.name}`} className="btn-icon -mr-2">
                    <X className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-3">
            <PersonFields
              id="person"
              person={person}
              onChange={(change) => {
                setPerson((p) => ({ ...p, ...change }));
                setError(null);
              }}
            />
          </div>
          {error && (
            <p role="alert" className="mt-3 text-sm font-medium text-outflow">
              {error}
            </p>
          )}
          <button type="button" onClick={addAnother} disabled={!person.name.trim()} className="btn-quiet mt-4 w-full">
            <Plus className="h-4 w-4" /> Mais uma pessoa
          </button>
        </fieldset>
        <p className="text-sm text-muted">
          {user ? "Com WhatsApp ou e-mail, a pessoa recebe o convite no app. " : "Ninguém precisa ter o app. "}
          Dá pra mudar tudo depois, em Grupo.
        </p>
        <button type="submit" disabled={!name.trim()} className="btn-primary min-h-14 w-full text-base">
          Criar grupo
        </button>
      </form>
    </Dialog>
  );
}
