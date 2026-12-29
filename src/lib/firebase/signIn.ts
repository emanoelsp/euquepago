import { FirebaseError } from "firebase/app";
import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  FacebookAuthProvider,
  GoogleAuthProvider,
  linkWithCredential,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
  type Auth,
  type OAuthCredential,
  type User,
} from "firebase/auth";

export type SignInRequest =
  | { method: "google" | "facebook" }
  | { method: "password"; email: string; password: string }
  | { method: "create"; name: string; email: string; password: string };

/** Só aparece depois que o app da Meta existir: antes disso o botão daria sempre erro. */
export const isFacebookEnabled = process.env.NEXT_PUBLIC_FACEBOOK_LOGIN === "1";

// Conta do Facebook à espera de a pessoa provar, por outra forma de entrar, que é dona do mesmo e-mail.
let pendingFacebook: { credential: OAuthCredential; email: string; expiresAt: number } | null = null;
const PENDING_MS = 10 * 60_000;

const MESSAGES: Record<string, string> = {
  "auth/popup-blocked": "O navegador bloqueou a janela de login. Libere os pop-ups e tente de novo.",
  "auth/network-request-failed": "Sem conexão para entrar. Confira a internet e tente de novo.",
  "auth/user-mismatch": "Esse login é de outra conta. Use o mesmo com que você entrou.",
  "auth/operation-not-allowed": "Esta forma de entrar ainda não foi ativada.",
  "auth/invalid-credential": "E-mail ou senha incorretos. Se você criou a conta com o Google, entre por ele.",
  "auth/wrong-password": "Senha incorreta.",
  "auth/user-not-found": "E-mail ou senha incorretos.",
  "auth/invalid-email": "Confira o e-mail: ele parece incompleto.",
  "auth/email-already-in-use": "Já existe conta com este e-mail. Entre com a senha ou com o Google.",
  "auth/weak-password": "Escolha uma senha com pelo menos 8 caracteres.",
  "auth/password-does-not-meet-requirements": "Escolha uma senha mais forte, com letras e números.",
  "auth/too-many-requests": "Muitas tentativas seguidas. Espere alguns minutos e tente de novo.",
};

const codeOf = (err: unknown) => (err instanceof FirebaseError ? err.code : "");

/** Mensagem para mostrar, ou `null` quando a pessoa só fechou a janela. */
function describeError(err: unknown): string | null {
  const code = codeOf(err);
  if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") return null;
  if (!MESSAGES[code]) console.error("Erro no login:", err);
  return MESSAGES[code] ?? "O login não foi concluído. Tente de novo.";
}

export function usesOnlyPassword(user: User): boolean {
  return user.providerData.every((p) => p.providerId === EmailAuthProvider.PROVIDER_ID);
}

/** O leitor de notas só atende quem tem e-mail confirmado (mesma regra em `firestore.rules`). */
export function hasConfirmedIdentity(user: User): boolean {
  return user.emailVerified || !usesOnlyPassword(user);
}

/** Pede o login de novo antes de uma ação sem volta. */
export async function confirmIdentity(
  user: User,
  password: string
): Promise<{ confirmed: boolean; error: string | null }> {
  try {
    if (usesOnlyPassword(user)) {
      await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email ?? "", password));
    } else {
      const usesGoogle = user.providerData.some((p) => p.providerId === GoogleAuthProvider.PROVIDER_ID);
      await reauthenticateWithPopup(user, usesGoogle ? new GoogleAuthProvider() : new FacebookAuthProvider());
    }
    return { confirmed: true, error: null };
  } catch (err) {
    return { confirmed: false, error: describeError(err) };
  }
}

async function linkPendingFacebook(user: User) {
  if (!pendingFacebook) return;
  const { credential, email, expiresAt } = pendingFacebook;
  pendingFacebook = null;
  // Outra pessoa pode entrar em seguida no mesmo aparelho: o Facebook de uma nunca abre a conta da outra.
  const isSamePerson = user.emailVerified && user.email?.toLowerCase() === email.toLowerCase();
  if (!isSamePerson || Date.now() > expiresAt) return;
  // Já entrou: se a ligação falhar, só o atalho pelo Facebook fica para depois.
  await linkWithCredential(user, credential).catch((err) => console.error("Erro ao ligar o Facebook:", err));
}

/** Devolve a mensagem de erro para mostrar, ou `null` se deu certo ou a pessoa desistiu. */
export async function signInWith(auth: Auth, request: SignInRequest): Promise<string | null> {
  try {
    if (request.method === "facebook") {
      pendingFacebook = null;
      const facebook = new FacebookAuthProvider();
      facebook.addScope("email");
      await signInWithPopup(auth, facebook);
      return null;
    }
    if (request.method === "create") {
      pendingFacebook = null;
      const { user } = await createUserWithEmailAndPassword(auth, request.email, request.password);
      // A conta já existe: nome e e-mail de confirmação podem ser refeitos depois.
      await Promise.all([updateProfile(user, { displayName: request.name }), sendEmailVerification(user)]).catch((err) =>
        console.error("Erro ao completar o cadastro:", err)
      );
      return null;
    }

    let user: User;
    if (request.method === "password") {
      ({ user } = await signInWithEmailAndPassword(auth, request.email, request.password));
    } else {
      const google = new GoogleAuthProvider();
      google.setCustomParameters({ prompt: "select_account" });
      ({ user } = await signInWithPopup(auth, google));
    }
    await linkPendingFacebook(user);
    return null;
  } catch (err) {
    if (codeOf(err) === "auth/account-exists-with-different-credential") {
      const credential = FacebookAuthProvider.credentialFromError(err as FirebaseError);
      const email = (err as FirebaseError).customData?.email;
      pendingFacebook =
        credential && typeof email === "string" ? { credential, email, expiresAt: Date.now() + PENDING_MS } : null;
      return "Você já tem conta com este e-mail. Entre como das outras vezes e o Facebook passa a funcionar também.";
    }
    return describeError(err);
  }
}

export async function requestPasswordReset(auth: Auth, email: string): Promise<string | null> {
  try {
    await sendPasswordResetEmail(auth, email);
    return null;
  } catch (err) {
    // Não revela se o e-mail tem conta.
    return codeOf(err) === "auth/user-not-found" ? null : describeError(err);
  }
}

export async function resendConfirmation(user: User): Promise<string | null> {
  try {
    await sendEmailVerification(user);
    return null;
  } catch (err) {
    return describeError(err);
  }
}
