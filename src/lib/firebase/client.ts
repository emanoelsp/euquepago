import { initializeApp, getApps, getApp, type FirebaseApp } from "firebase/app";
import { connectAuthEmulator, getAuth, signOut, type Auth } from "firebase/auth";
import {
  clearIndexedDbPersistence,
  connectFirestoreEmulator,
  initializeFirestore,
  getFirestore,
  memoryLocalCache,
  persistentLocalCache,
  persistentMultipleTabManager,
  terminate,
  waitForPendingWrites,
  type Firestore,
} from "firebase/firestore";
import { getStorage, type FirebaseStorage } from "firebase/storage";

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

/** Campo opcional vazio chega como `undefined`; sem isto o Firestore recusa o documento inteiro. */
export const FIRESTORE_SETTINGS = { ignoreUndefinedProperties: true };

const CLEAR_CACHE_FLAG = "fluxofin_clear_cache";
const CLEAR_TIMEOUT_MS = 3000;

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey &&
    firebaseConfig.authDomain &&
    firebaseConfig.projectId &&
    firebaseConfig.appId
);

/** Projeto `demo-*` nunca fala com o Firebase real, então a opção não tem efeito em produção. */
const useEmulators =
  process.env.NEXT_PUBLIC_FIREBASE_EMULATORS === "1" && firebaseConfig.projectId?.startsWith("demo-");

let appInstance: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let dbInstance: Firestore | null = null;
let storageInstance: FirebaseStorage | null = null;

export function getFirebaseServices() {
  if (!isFirebaseConfigured || typeof window === "undefined") {
    return { app: null, auth: null, db: null, storage: null };
  }

  if (!appInstance) {
    appInstance = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
    authInstance = getAuth(appInstance);
    authInstance.languageCode = "pt-BR";
    try {
      dbInstance = initializeFirestore(appInstance, {
        ...FIRESTORE_SETTINGS,
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
        }),
      });
    } catch {
      dbInstance = getFirestore(appInstance);
    }
    if (useEmulators) {
      connectAuthEmulator(authInstance, "http://127.0.0.1:9099", { disableWarnings: true });
      connectFirestoreEmulator(dbInstance, "127.0.0.1", 8080);
    }
    storageInstance = getStorage(appInstance);
  }

  return {
    app: appInstance,
    auth: authInstance,
    db: dbInstance,
    storage: storageInstance,
  };
}

/** Com os dados presos por outra aba, o navegador não dá erro: a limpeza só não termina nunca. */
function clearCache(db: Firestore): Promise<void> {
  return Promise.race([
    clearIndexedDbPersistence(db),
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error("Outra aba ainda usa o cache.")), CLEAR_TIMEOUT_MS)
    ),
  ]);
}

/** Refaz a limpeza que falhou ao sair (outra aba aberta). Chamar antes de qualquer leitura. */
export async function clearPendingCache() {
  const { app, db } = getFirebaseServices();
  if (!app || !db || !localStorage.getItem(CLEAR_CACHE_FLAG)) return;
  try {
    await clearCache(db);
    localStorage.removeItem(CLEAR_CACHE_FLAG);
  } catch {
    // A marca fica e a limpeza é refeita na próxima abertura. Até lá, sem cache no aparelho: o banco preso à
    // limpeza não responde mais, e o que está nele pode ser de outra pessoa.
    void terminate(db).catch(() => {});
    dbInstance = initializeFirestore(app, { ...FIRESTORE_SETTINGS, localCache: memoryLocalCache() });
    if (useEmulators) connectFirestoreEmulator(dbInstance, "127.0.0.1", 8080);
  }
}

/** `false` se algo salvo neste aparelho ainda não chegou à nuvem. */
export async function allWritesSent(timeoutMs = 3000): Promise<boolean> {
  const { db } = getFirebaseServices();
  if (!db) return true;
  return Promise.race([
    waitForPendingWrites(db).then(() => true),
    new Promise<boolean>((resolve) => setTimeout(() => resolve(false), timeoutMs)),
  ]);
}

/** Sai da conta e apaga os dados financeiros guardados neste aparelho. */
export async function signOutAndClear(destination = "/") {
  const { auth, db } = getFirebaseServices();
  if (!auth || !db) return;
  await signOut(auth);
  localStorage.setItem(CLEAR_CACHE_FLAG, "1");
  try {
    await terminate(db);
    await clearCache(db);
    localStorage.removeItem(CLEAR_CACHE_FLAG);
  } catch {
    // clearPendingCache tenta de novo na próxima abertura.
  }
  // O Firestore encerrado só volta a funcionar numa página nova.
  window.location.assign(destination);
}
