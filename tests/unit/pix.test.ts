import { expect, it } from "vitest";
import { buildPixCode, buildPixLink, normalizePixKey, readPixLink } from "@/lib/finance/pix";

it.each([
  ["Ana@Email.com ", "ana@email.com"],
  ["(11) 98765-4321", "+5511987654321"],
  ["11987654321", "+5511987654321"],
  ["+55 11 98765-4321", "+5511987654321"],
  ["5511987654321", "+5511987654321"],
  ["529.982.247-25", "52998224725"],
  ["11.222.333/0001-81", "11222333000181"],
  ["12.ABC.345/01DE-35", "12ABC34501DE35"],
  ["123E4567-E12B-12D1-A456-426655440000", "123e4567-e12b-12d1-a456-426655440000"],
])("chave %s vira %s", (digitada, chave) => expect(normalizePixKey(digitada)).toBe(chave));

it.each(["", "Ana", "111.111.111-11", "529.982.247-26", "1234", "ana@", "Pix no banco tal"])(
  "não adivinha a chave: %s", (digitada) => expect(normalizePixKey(digitada)).toBeNull()
);

it("onze números que servem de CPF e de celular: só com a pontuação dá pra saber", () => {
  const ambiguo = Array.from({ length: 1000 }, (_, i) => `119${String(i).padStart(8, "0")}`)
    .find((n) => normalizePixKey(n) === null)!;
  expect(normalizePixKey(ambiguo.replace(/(...)(...)(...)(..)/, "$1.$2.$3-$4"))).toBe(ambiguo);
  expect(normalizePixKey(ambiguo.replace(/(..)(.....)(....)/, "($1) $2-$3"))).toBe(`+55${ambiguo}`);
});

it("código no formato do Banco Central: campos na ordem, valor e verificador", () => {
  const code = buildPixCode({ pixKey: "ana@email.com", receiverName: "José Ávila da Conceição Pereira", amountCents: 7050 })!;
  expect(code).toContain("540570.50");
  expect(code).toContain("5802BR5925Jose Avila da Conceicao P6008BRASILIA62070503***6304");
  expect(buildPixCode({ pixKey: "Ana", receiverName: "Ana" })).toBeNull();
});

it("verificador igual ao do exemplo do manual do Pix", () => {
  const code = buildPixCode({ pixKey: "123e4567-e12b-12d1-a456-426655440000", receiverName: "Fulano de Tal" });
  expect(code).toBe(
    "00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***63041D3D"
  );
});

it("link do WhatsApp leva chave, nome e valor inteiros; link mexido não abre", () => {
  const pix = { pixKey: "+5511988887777", receiverName: "José & Ana #1", amountCents: 7050 };
  const link = buildPixLink("https://app", pix);
  expect(link).not.toMatch(/[\s&]Ana|\+55/);
  expect(readPixLink(new URL(link).hash)).toEqual(pix);
  // O aviso de chave não confirmada vai junto.
  expect(readPixLink(new URL(buildPixLink("https://app", { ...pix, isNoted: true })).hash)).toEqual({ ...pix, isNoted: true });
  for (const hash of ["", "#", "#n=Ana&v=100", "#k=a@b.com&v=100", "#n=Ana&k=a@b.com&v=-1", "#n=Ana&k=a@b.com&v=1.5", `#n=Ana&v=1&k=${"x".repeat(201)}`]) {
    expect(readPixLink(hash)).toBeNull();
  }
});
