import { expect, it } from "vitest";
import { csvCell } from "@/lib/utils";

it("texto da nota não vira fórmula na planilha, e valor negativo continua número", () => {
  expect(csvCell('=HYPERLINK("http://x")')).toBe(`"'=HYPERLINK(""http://x"")"`);
  expect(["+cmd", "@SUM(A1)", "-1+2"].map(csvCell)).toEqual(["'+cmd", "'@SUM(A1)", "'-1+2"]);
  expect(["-12,50", "Padaria", -3].map(csvCell)).toEqual(["-12,50", "Padaria", "-3"]);
  expect(csvCell("a;b\r")).toBe('"a;b\r"');
});
