import { expect, it } from "vitest";
import { cameraPlan } from "@/lib/camera";

it("câmera liberada abre sozinha; esquecida pelo navegador, usa a do aparelho; nunca liberada, espera o toque", () => {
  expect(cameraPlan("granted", false, true)).toBe("open");
  expect(cameraPlan("prompt", true, true)).toBe("device");
  expect(cameraPlan("unknown", true, true)).toBe("device");
  expect(cameraPlan("prompt", false, true)).toBe("ask");
  // No computador, a "câmera do aparelho" seria só a janela de arquivos.
  expect(cameraPlan("prompt", true, false)).toBe("ask");
});
