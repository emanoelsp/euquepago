import { FirebaseError } from "firebase/app";
import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  FacebookAuthProvider,
  GoogleAuthProvider,
  linkWithCredential,
  linkWithPhoneNumber,
  reauthenticateWithCredential,
  reauthenticateWithPhoneNumber,
  PhoneAuthProvider,
  RecaptchaVerifier,
  reauthenticateWithPopup,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPhoneNumber,
  signInWithPopup,
  updateProfile,
  unlink,
  type Auth,
  type ConfirmationResult,
  type OAuthCredential,
  type User,
} from "firebase/auth";

export type SignInRequest =
  | { method: "google" | "facebook" }
  | { method: "password"; email: string; password: string }
  | { method: "create"; name: string; email: string; password: string };

/** Só aparece depois que o app da Meta existir: antes disso o botão daria sempre erro. */
export const isFacebookEnabled = process.env.NEXT_PUBLIC_FACEBOOK_LOGIN === "1";
/** Só aparece depois de o dono ativar o SMS no Firebase, que é pago. */
export const isPhoneEnabled = process.env.NEXT_PUBLIC_PHONE_LOGIN === "1";

// Conta do Facebook à espera de a pessoa provar, por outra forma de entrar, que é dona do mesmo e-mail.
let pendingFacebook: { credential: OAuthCredential; email: string; expiresAt: number } | null = null;
const PENDING_MS = 10 * 60_000;

const MESSAGES: Record<string, string> = {
  "auth/popup-blocked": "O navegador bloqueou a janela de login. Libere os pop-ups e tente de novo.",
  "auth/network-request-failed": "Sem conexão pra entrar. Confira a internet e tente de novo.",
  "auth/user-mismatch": "Esse login é de outra conta. Use o mesmo com que você entrou.",
  "auth/operation-not-allowed": "Esta forma de entrar ainda não foi ativada.",
  "auth/invalid-credential": "E-mail ou senha incorretos. Se você criou a conta com o Google, entre por ele.",
  "auth/wrong-password": "Senha incorreta.",
  "auth/user-not-found": "E-mail ou senha incorretos.",
  "auth/invalid-email": "Confira o e-mail: ele parece incompleto.",
  "auth/email-already-in-use": "Já existe conta com este e-mail. Entre com a senha ou com o Google.",
  "auth/weak-password": "Escolha uma senha com pelo menos 8 caracteres.",
  "auth/password-does-not-meet-requirements": "Escolha uma senha mais forte, com letras e números.",
  "auth/invalid-phone-number": "Confira o celular: DDD e nove dígitos.",
  "auth/invalid-verification-code": "Código errado. Confira o SMS e tente de novo.",
  "auth/code-expired": "O código venceu. Peça outro.",
  "auth/credential-already-in-use": "Este celular já é de outra conta.",
  "auth/account-exists-with-different-credential": "Este celular já é de outra conta.",
  "auth/provider-already-linked": "Sua conta já tem um celular.",
  "auth/quota-exceeded": "Não estamos conseguindo mandar SMS agora. Entre de outro jeito.",
  "auth/captcha-check-failed": "A verificação de segurança falhou. Tente de novo.",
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

/** Só com outro jeito de entrar: senão a pessoa ficaria fora da própria conta. */
export const canRemovePhone = (user: User) => user.phoneNumber !== null && user.providerData.length > 1;

/** Devolve a mensagem de erro para mostrar, ou `null`. */
export async function removePhone(user: User): Promise<string | null> {
  try {
    await unlink(user, PhoneAuthProvider.PROVIDER_ID);
    return null;
  } catch (err) {
    return describeError(err);
  }
}

/** Como a pessoa prova de novo que é ela. */
export function identityProof(user: User): "popup" | "password" | "phone" {
  const has = (id: string) => user.providerData.some((p) => p.providerId === id);
  if (has(GoogleAuthProvider.PROVIDER_ID) || has(FacebookAuthProvider.PROVIDER_ID)) return "popup";
  return has(EmailAuthProvider.PROVIDER_ID) ? "password" : "phone";
}

export type SmsCheck = { confirm: (code: string) => Promise<string | null> };

/**
 * Manda o código por SMS, para entrar, ligar o celular à conta aberta ou provar que é a mesma pessoa.
 * `container` recebe a verificação contra robôs do Google.
 */
export async function sendSmsCode(
  auth: Auth, purpose: "signIn" | "link" | "confirm", phone: string, container: HTMLElement
): Promise<{ check: SmsCheck; error: null } | { check: null; error: string }> {
  // Quem abrisse conta com o e-mail de outra pessoa continuaria entrando pelo próprio celular depois de ela recuperar a conta.
  if (purpose === "link" && auth.currentUser?.email && !auth.currentUser.emailVerified) {
    return { check: null, error: "Confirme seu e-mail antes de pôr o celular." };
  }
  // Um elemento novo a cada envio: o Google não aceita usar o mesmo duas vezes.
  const verifier = new RecaptchaVerifier(auth, container.appendChild(document.createElement("div")), { size: "invisible", badge: "inline" });
  try {
    const user = auth.currentUser;
    let sent: ConfirmationResult;
    if (purpose === "signIn") sent = await signInWithPhoneNumber(auth, phone, verifier);
    else if (!user) return { check: null, error: "Entre na sua conta primeiro." };
    else if (purpose === "link") sent = await linkWithPhoneNumber(user, phone, verifier);
    else sent = await reauthenticateWithPhoneNumber(user, phone, verifier);
    return {
      check: {
        confirm: async (code) => {
          try {
            await sent.confirm(code);
            return null;
          } catch (err) {
            return describeError(err);
          }
        },
      },
      error: null,
    };
  } catch (err) {
    return { check: null, error: describeError(err) ?? "O SMS não foi enviado. Tente de novo." };
  } finally {
    verifier.clear();
    container.replaceChildren();
  }
}

/** Pede o login de novo antes de uma ação sem volta. O celular é confirmado antes, por `sendSmsCode`. */
export async function confirmIdentity(
  user: User,
  password: string
): Promise<{ confirmed: boolean; error: string | null }> {
  try {
    const proof = identityProof(user);
    if (proof === "phone") return { confirmed: true, error: null };
    if (proof === "password") {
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
