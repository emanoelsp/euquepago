import { afterEach, beforeEach, expect, it, vi } from "vitest";

const { limpar, iniciar, encerrar } = vi.hoisted(() => ({ limpar: vi.fn(), iniciar: vi.fn(), encerrar: vi.fn() }));
vi.mock("firebase/app", () => ({ initializeApp: () => ({}), getApps: () => [], getApp: vi.fn() }));
vi.mock("firebase/auth", () => ({ getAuth: () => ({}), signOut: async () => {}, connectAuthEmulator: vi.fn() }));
vi.mock("firebase/storage", () => ({ getStorage: () => ({}) }));
vi.mock("firebase/firestore", () => ({
  clearIndexedDbPersistence: limpar,
  initializeFirestore: iniciar,
  terminate: encerrar,
  getFirestore: vi.fn(),
  connectFirestoreEmulator: vi.fn(),
  waitForPendingWrites: vi.fn(),
  persistentLocalCache: () => "aparelho",
  persistentMultipleTabManager: vi.fn(),
  memoryLocalCache: () => "memoria",
}));

const MARCA = "fluxofin_clear_cache";
const irPara = vi.fn();
let guardado: Map<string, string>;

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers();
  for (const nome of ["API_KEY", "AUTH_DOMAIN", "PROJECT_ID", "APP_ID"]) vi.stubEnv(`NEXT_PUBLIC_FIREBASE_${nome}`, "teste");
  guardado = new Map([[MARCA, "1"]]);
  vi.stubGlobal("window", { location: { assign: irPara } });
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => guardado.get(k) ?? null,
    setItem: (k: string, v: string) => guardado.set(k, v),
    removeItem: (k: string) => guardado.delete(k),
  });
  iniciar.mockImplementation((_app, { localCache }) => ({ localCache }));
  encerrar.mockResolvedValue(undefined);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it("dados presos por outra aba não travam o login: segue sem cache e tenta limpar na próxima abertura", async () => {
  limpar.mockReturnValue(new Promise(() => {}));
  const { clearPendingCache, getFirebaseServices } = await import("@/lib/firebase/client");
  const terminou = vi.fn();
  void clearPendingCache().then(terminou);
  await vi.advanceTimersByTimeAsync(5000);
  expect(terminou).toHaveBeenCalledOnce();
  expect(getFirebaseServices().db).toEqual({ localCache: "memoria" });
  expect(guardado.has(MARCA)).toBe(true);
});

it("limpeza que dá certo apaga a marca e mantém o cache do aparelho", async () => {
  limpar.mockResolvedValue(undefined);
  const { clearPendingCache, getFirebaseServices } = await import("@/lib/firebase/client");
  await clearPendingCache();
  expect(getFirebaseServices().db).toEqual({ localCache: "aparelho" });
  expect(guardado.has(MARCA)).toBe(false);
});

it("sair da conta também não trava com outra aba aberta", async () => {
  limpar.mockReturnValue(new Promise(() => {}));
  const { signOutAndClear } = await import("@/lib/firebase/client");
  void signOutAndClear();
  await vi.advanceTimersByTimeAsync(5000);
  expect(irPara).toHaveBeenCalledWith("/");
});
