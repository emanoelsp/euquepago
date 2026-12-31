import { expect, it } from "vitest";
import { formatContact, normalizeContact } from "@/lib/contact";
import { receiptQuotaKey } from "@/lib/finance/receiptQuotaKey";
import { membersFromNames } from "@/lib/finance/splitwise";

it("celular e e-mail viram um contato só, do jeito que o login guarda", () => {
  for (const raw of ["(11) 98888-7777", "11988887777", "011 98888-7777", "+55 11 98888-7777", "5511988887777"]) {
    expect(normalizeContact(raw)).toBe("+5511988887777");
  }
  expect(normalizeContact(" Bia@Teste.com ")).toBe("bia@teste.com");
  expect(normalizeContact("+1 650 555 3434")).toBe("+16505553434");
  for (const raw of ["", "988887777", "1133334444", "bia@", "+55 11 3333-4444", "Bia"]) expect(normalizeContact(raw)).toBeNull();
  expect(formatContact("+5511988887777")).toBe("(11) 98888-7777");
});

it("lista de nomes aceita contato junto", () => {
  expect(membersFromNames("Ana, bia@email.com, Caio 11 98888-7777, 21 97777-6666, Turma 2024, ana").map((m) => [m.name, m.contact])).toEqual([
    ["Ana", undefined], ["bia", "bia@email.com"], ["Caio", "+5511988887777"], ["(21) 97777-6666", "+5521977776666"], ["Turma 2024", undefined],
  ]);
});

it("conta só de celular tem cota própria no leitor", async () => {
  const chave = (phone_number: string) => receiptQuotaKey({ phone_number });
  expect(await chave("+5511988887777")).toMatch(/^[a-f0-9]{64}$/);
  expect(await chave("+5511988887777")).not.toBe(await chave("+5511988887778"));
});
