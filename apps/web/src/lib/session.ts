import type { PublicUser } from "@caro/shared";
import { api } from "./api";
import { forgetDevice, keepSubscribed, type PushBrowser } from "./push";

// Marca de que en este dispositivo hay una sesión abierta: la portada la mira antes de pintar, para
// no mostrar por un instante lo de quien no tiene cuenta. Es solo una pista: quién es lo dice la API.
export const SESSION_KEY = "session";

// Al cargar la portada. Va sin imports ni constantes de afuera: se copia tal cual en un script en
// línea.
export function restoreSession(): void {
  try {
    if (localStorage.getItem("session") === "1") document.documentElement.dataset.session = "";
  } catch {
    // Sin almacenamiento: se ve un instante lo de quien no tiene cuenta.
  }
}

export function rememberSession(open: boolean): void {
  if (open) document.documentElement.dataset.session = "";
  else delete document.documentElement.dataset.session;
  try {
    if (open) localStorage.setItem(SESSION_KEY, "1");
    else localStorage.removeItem(SESSION_KEY);
  } catch {
    // Sin almacenamiento no hay nada que recordar.
  }
}

// Cierra la sesión y dice si se pudo: si no, la cookie sigue valiendo y hay que decírselo.
// El celular puede quedar en otras manos: los avisos de las citas de una clienta no siguen llegando
// acá. Los de Caro sí, porque los apaga ella con su botón. Se confirma de quién es el dispositivo
// antes de salir, que después ya no hay sesión; si no se sabe, no se toca.
export async function signOut(
  role: PublicUser["role"],
  browser: PushBrowser,
  device?: ReturnType<typeof keepSubscribed>,
): Promise<boolean> {
  const owner = role === "client" ? ((await device) ?? (await keepSubscribed(browser))) : undefined;
  const result = await api.logout();
  if (!result.ok) return false;
  rememberSession(false);
  if (owner === "mine") void forgetDevice(browser);
  return true;
}
