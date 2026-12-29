import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const alias = { "@": fileURLToPath(new URL("./src", import.meta.url)) };

export default defineConfig({
  test: {
    // Os testes de rules dividem o mesmo emulador: um arquivo por vez.
    fileParallelism: false,
    projects: [
      {
        resolve: { alias },
        test: { name: "unit", include: ["tests/unit/**/*.test.ts"], environment: "node" },
      },
      {
        resolve: { alias },
        test: { name: "rules", include: ["tests/rules/**/*.test.ts"], environment: "node", testTimeout: 20_000 },
      },
    ],
  },
});
