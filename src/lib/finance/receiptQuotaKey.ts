/** Parte do token do Firebase que identifica a pessoa. */
export interface IdentityClaims {
  email?: unknown;
  email_verified?: unknown;
  phone_number?: unknown;
  firebase?: { identities?: Record<string, unknown> };
}

/**
 * Código da cota de leituras em `receiptUsage/{código}`. Sai do e-mail confirmado (ou do Facebook,
 * que não confirma e-mail, ou do celular), e não do `uid`: excluir a conta e criar outra não zera o dia.
 * `null` = identidade não confirmada, sem direito a leitura. A mesma conta existe em `receiptKey()`,
 * nas firestore.rules: mude as duas juntas.
 */
export async function receiptQuotaKey(claims: IdentityClaims): Promise<string | null> {
  const identity = confirmedIdentity(claims);
  if (!identity) return null;
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(identity));
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function confirmedIdentity({ email, email_verified, phone_number, firebase }: IdentityClaims): string | null {
  if (email_verified === true && typeof email === "string" && email) {
    // nome+qualquercoisa@ cai na mesma caixa de entrada que nome@.
    return `email:${email.toLowerCase().replace(/[+][^@]*@/g, "@")}`;
  }
  const facebookIds = firebase?.identities?.["facebook.com"];
  if (Array.isArray(facebookIds) && facebookIds.length > 0) return `facebook:${facebookIds[0]}`;
  return typeof phone_number === "string" && phone_number ? `phone:${phone_number}` : null;
}
