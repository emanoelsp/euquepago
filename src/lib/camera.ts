const STORAGE_KEY = "euquepago_camera";

/** `open`: já liberada, abre sozinha. `device`: usa a câmera do aparelho, que não pede permissão. `ask`: espera o toque. */
export type CameraPlan = "open" | "device" | "ask";

/** Quem guarda a permissão é o navegador. O do iPhone esquece, e quem já liberou uma vez não precisa responder de novo. */
export const cameraPlan = (permission: PermissionState | "unknown", wasAllowed: boolean, isTouch: boolean): CameraPlan =>
  permission === "granted" ? "open" : wasAllowed && isTouch ? "device" : "ask";

export async function readCameraPlan(): Promise<CameraPlan> {
  // Navegador que não sabe responder sobre a câmera recusa a pergunta.
  const permission = await Promise.resolve(navigator.permissions?.query({ name: "camera" as PermissionName }))
    .then((status) => status?.state ?? "unknown")
    .catch(() => "unknown" as const);
  return cameraPlan(permission, localStorage.getItem(STORAGE_KEY) === "1", window.matchMedia("(pointer: coarse)").matches);
}

export const rememberCamera = () => localStorage.setItem(STORAGE_KEY, "1");
