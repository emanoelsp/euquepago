import { quotaDay } from "@/lib/finance/receipt";

export type QuotaResult = "ok" | "unauthenticated" | "unconfirmed" | "denied";

const FIRESTORE_URL = "https://firestore.googleapis.com";

/** Projeto `demo-*` só existe no emulador: em produção a variável é ignorada. */
function firestoreUrl(projectId: string): string {
  const emulator = process.env.FIRESTORE_EMULATOR_HOST;
  return emulator && projectId.startsWith("demo-") ? `http://${emulator}` : FIRESTORE_URL;
}

/** Só para montar o caminho e explicar a recusa. Quem confere o token e aplica as regras é o Firestore. */
function readClaims(idToken: string): { uid: string; isConfirmed: boolean } | null {
  try {
    const { sub, email_verified, firebase } = JSON.parse(Buffer.from(idToken.split(".")[1], "base64url").toString());
    if (typeof sub !== "string" || !/^[\w-]{1,128}$/.test(sub)) return null;
    return { uid: sub, isConfirmed: firebase?.sign_in_provider !== "password" || email_verified === true };
  } catch {
    return null;
  }
}

/**
 * Soma uma leitura à cota do dia, com a identidade da própria pessoa. O Firestore valida o token e
 * a regra de `users/{uid}/usage` aplica o limite; assim o servidor não precisa de conta de serviço.
 */
export async function consumeReceiptQuota(idToken: string, projectId: string): Promise<QuotaResult> {
  const claims = readClaims(idToken);
  if (!claims) return "unauthenticated";

  const database = `projects/${projectId}/databases/(default)`;
  const res = await fetch(`${firestoreUrl(projectId)}/v1/${database}/documents:commit`, {
    method: "POST",
    headers: { Authorization: `Bearer ${idToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      writes: [
        {
          transform: {
            document: `${database}/documents/users/${claims.uid}/usage/${quotaDay()}`,
            fieldTransforms: [{ fieldPath: "receipts", increment: { integerValue: "1" } }],
          },
        },
      ],
    }),
    cache: "no-store",
  });

  if (res.ok) return "ok";
  if (res.status === 401) return "unauthenticated";
  if (res.status === 403) return claims.isConfirmed ? "denied" : "unconfirmed";
  throw new Error(`Firestore respondeu ${res.status} ao contar a leitura.`);
}
