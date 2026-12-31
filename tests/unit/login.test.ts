import { FirebaseError } from "firebase/app";
import type { Auth, User } from "firebase/auth";
import { expect, it, vi } from "vitest";
import { canRemovePhone, requestPasswordReset, sendSmsCode, signInWith } from "@/lib/firebase/signIn";

const { popup, ligar, senha, redefinir, ligarCelular } = vi.hoisted(() => ({
  popup: vi.fn(), ligar: vi.fn(), senha: vi.fn(), redefinir: vi.fn(), ligarCelular: vi.fn(),
}));
vi.mock("firebase/auth", () => {
  class Provider {
    addScope() {}
    setCustomParameters() {}
    static credentialFromError() {
      return "credencial-facebook";
    }
  }
  return { EmailAuthProvider: Provider, FacebookAuthProvider: Provider, GoogleAuthProvider: Provider, signInWithPopup: popup, signInWithEmailAndPassword: senha, sendPasswordResetEmail: redefinir, linkWithCredential: ligar, linkWithPhoneNumber: ligarCelular, PhoneAuthProvider: Provider, RecaptchaVerifier: class { clear() {} } };
});

const auth = {} as Auth;

it("mesmo e-mail nos dois: explica, e o próximo login com Google liga o Facebook uma vez só", async () => {
  popup.mockRejectedValueOnce(new FirebaseError("auth/account-exists-with-different-credential", "", { email: "Ana@teste.com" }));
  expect(await signInWith(auth, { method: "facebook" })).toMatch(/Entre como das outras vezes/);
  const ana = { email: "ana@teste.com", emailVerified: true };
  popup.mockResolvedValue({ user: ana });
  ligar.mockResolvedValue({});
  expect(await signInWith(auth, { method: "google" })).toBeNull();
  await signInWith(auth, { method: "google" });
  expect(ligar.mock.calls).toEqual([[ana, "credencial-facebook"]]);
});

it("Facebook à espera nunca é ligado à conta de outra pessoa, nem a e-mail sem confirmação", async () => {
  for (const user of [{ email: "bia@teste.com", emailVerified: true }, { email: "ana@teste.com", emailVerified: false }]) {
    ligar.mockClear();
    popup.mockRejectedValueOnce(
      new FirebaseError("auth/account-exists-with-different-credential", "", { email: "ana@teste.com" })
    );
    await signInWith(auth, { method: "facebook" });
    popup.mockResolvedValueOnce({ user });
    await signInWith(auth, { method: "google" });
    expect(ligar).not.toHaveBeenCalled();
  }
});

it("fechar a janela não é erro; bloqueio de pop-up é explicado", async () => {
  popup.mockRejectedValueOnce(new FirebaseError("auth/popup-closed-by-user", ""));
  expect(await signInWith(auth, { method: "google" })).toBeNull();
  vi.spyOn(console, "error").mockImplementation(() => {});
  popup.mockRejectedValueOnce(new FirebaseError("auth/popup-blocked", ""));
  expect(await signInWith(auth, { method: "google" })).toMatch(/pop-ups/);
});

it("senha errada não diz se o e-mail tem conta, nem o pedido de nova senha", async () => {
  senha.mockRejectedValue(new FirebaseError("auth/invalid-credential", ""));
  expect(await signInWith(auth, { method: "password", email: "a@b.com", password: "x" })).toMatch(/E-mail ou senha/);
  redefinir.mockRejectedValue(new FirebaseError("auth/user-not-found", ""));
  expect(await requestPasswordReset(auth, "a@b.com")).toBeNull();
});

it("celular só entra na conta com e-mail confirmado: quem usou o e-mail de outra pessoa não fica com a porta aberta", async () => {
  vi.stubGlobal("document", { createElement: () => ({}) });
  const container = { appendChild: (el: unknown) => el, replaceChildren() {} } as unknown as HTMLElement;
  const ligarEm = (user: object) => sendSmsCode({ currentUser: user } as Auth, "link", "+5511988887777", container);

  expect((await ligarEm({ email: "vitima@teste.com", emailVerified: false })).error).toMatch(/Confirme seu e-mail/);
  expect(ligarCelular).not.toHaveBeenCalled();
  expect((await ligarEm({ email: "ana@teste.com", emailVerified: true })).error).toBeNull();
  expect(ligarCelular).toHaveBeenCalledOnce();
  vi.unstubAllGlobals();
});

it("não deixa tirar o celular quando ele é o único jeito de entrar", () => {
  const conta = (n: number) => ({ phoneNumber: "+5511988887777", providerData: Array(n).fill({}) }) as unknown as User;
  expect([canRemovePhone(conta(1)), canRemovePhone(conta(2))]).toEqual([false, true]);
});
