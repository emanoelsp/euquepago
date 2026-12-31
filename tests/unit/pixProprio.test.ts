import { expect, test } from "vitest";
import { shareProfile } from "@/lib/finance/splitwise";
import { fromGroupDoc } from "@/lib/storage/groupStore";

const bia = { uid: "bia", contacts: ["bia@teste.com"] };
const grupo = (id: string, pixDoDono?: string, profiles = {}) =>
  fromGroupDoc(
    {
      id,
      name: id,
      ownerUid: "eva",
      memberUids: ["eva"],
      createdAtISO: "2026-12-30T00:00:00.000Z",
      status: "open",
      members: [{ id: "m_eva", name: "Eva" }, { id: "m_bia", name: "Bia", ...(pixDoDono && { pixKey: pixDoDono }) }],
      memberEmails: ["bia@teste.com"],
      memberIdByKey: { eva: "m_eva", "bia@teste.com": "m_bia" },
      profiles,
      expenseById: {},
      paymentById: {},
    },
    bia
  );

test("chave Pix posta por outra pessoa no meu nome nunca vira a minha", () => {
  const golpe = grupo("golpe", "eva@golpe.com");
  expect(golpe.members[1].pixKey).toBeUndefined();
  expect(shareProfile(grupo("praia"), [golpe], "Bia").pixKey).toBe("");
});

test("Pix de outro grupo é só sugestão, e a escolha de cada grupo é respeitada", () => {
  const casa = grupo("casa", undefined, { m_bia: { shareName: "Bia", pixKey: "bia@pix.com" } });
  expect(shareProfile(grupo("praia"), [casa])).toMatchObject({ pixKey: "bia@pix.com", isConfirmed: false });
  expect(shareProfile(casa, [casa]).isConfirmed).toBe(true);
  const semPix = grupo("churrasco", undefined, { m_bia: { shareName: "Bia", pixKey: "" } });
  expect(shareProfile(semPix, [casa])).toMatchObject({ pixKey: "", isConfirmed: true });
});

test("ninguém é ligado ao participante de quem criou, com o Pix dele", () => {
  const criado = {
    id: "golpe", name: "golpe", ownerUid: "eva", memberUids: ["eva"], createdAtISO: "2026-12-30", status: "open",
    members: [{ id: "m_eva", name: "Eva" }], memberEmails: ["bia@teste.com"], memberIdByKey: { eva: "m_eva", "bia@teste.com": "m_eva" },
    profiles: { m_eva: { shareName: "Bia", pixKey: "eva@golpe.com" } }, expenseById: {}, paymentById: {},
  };
  expect(() => fromGroupDoc(criado, bia)).toThrow("Participante repetido.");
});
