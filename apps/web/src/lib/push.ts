import type { PushSubscriptionInput } from "@caro/shared";
import { api } from "./api";

// Avisos push en el navegador, de Caro (RF18) y de las clientas (RF24). El componente usa esta interfaz para
// poder probarlo sin un navegador real.

// "ready": se pueden activar. "ios-install": iPhone o iPad sin instalar la página en la
// pantalla de inicio (Safari solo permite avisos así). "unsupported": no hay avisos.
export type PushSupport = "ready" | "ios-install" | "unsupported";

export interface PushBrowser {
  support(): PushSupport;
  permission(): NotificationPermission;
  // La suscripción de este dispositivo, si ya tiene una, y si se hizo con la clave actual del
  // servidor (si cambiaron las claves, la vieja ya no sirve).
  subscription(
    publicKey: string,
  ): Promise<{ current: PushSubscriptionInput; sameKey: boolean } | null>;
  // Pide el permiso (si hace falta) y suscribe el dispositivo con la clave del servidor.
  subscribe(publicKey: string): Promise<PushSubscriptionInput>;
  unsubscribe(): Promise<void>;
}

const SERVICE_WORKER = "/sw.js";

function isIos(): boolean {
  // Los iPad recientes se presentan como Mac, pero con pantalla táctil.
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.userAgent.includes("Macintosh") && navigator.maxTouchPoints > 1)
  );
}

function hasPush(): boolean {
  return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

// La clave VAPID llega en base64url; el navegador la pide en bytes.
export function base64UrlToBytes(value: string): Uint8Array<ArrayBuffer> {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

// Compara la clave con la que se suscribió el navegador con la del servidor. Si el navegador
// no la informa, se da por buena: mejor eso que quitar un dispositivo que sí funciona.
export function sameServerKey(
  applicationServerKey: ArrayBuffer | null,
  publicKey: string,
): boolean {
  if (!applicationServerKey) return true;
  const a = new Uint8Array(applicationServerKey);
  const b = base64UrlToBytes(publicKey);
  return a.length === b.length && a.every((byte, i) => byte === b[i]);
}

function toInput(subscription: PushSubscription): PushSubscriptionInput {
  return subscription.toJSON() as PushSubscriptionInput;
}

async function registration(): Promise<ServiceWorkerRegistration> {
  await navigator.serviceWorker.register(SERVICE_WORKER);
  return navigator.serviceWorker.ready;
}

export const browserPush: PushBrowser = {
  support() {
    if (hasPush()) return "ready";
    return isIos() ? "ios-install" : "unsupported";
  },
  permission() {
    return Notification.permission;
  },
  async subscription(publicKey) {
    const current = await (await registration()).pushManager.getSubscription();
    if (!current) return null;
    return {
      current: toInput(current),
      sameKey: sameServerKey(current.options.applicationServerKey, publicKey),
    };
  },
  async subscribe(publicKey) {
    const { pushManager } = await registration();
    // Si había una suscripción con otra clave (se cambiaron las claves del servidor), se
    // reemplaza: el navegador no deja suscribirse con dos claves.
    await (await pushManager.getSubscription())?.unsubscribe();
    const subscription = await pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: base64UrlToBytes(publicKey),
    });
    return toInput(subscription);
  },
  async unsubscribe() {
    await (await (await registration()).pushManager.getSubscription())?.unsubscribe();
  },
};

// Sin permiso no puede haber una suscripción: ni hace falta preguntar.
const mayBeSubscribed = (browser: PushBrowser) =>
  browser.support() === "ready" && browser.permission() === "granted";

// Vuelve a anotar este dispositivo, si ya tenía los avisos, a nombre de quien abrió la sesión. Hace
// falta después de cambiar la contraseña, que saca todos los dispositivos de la cuenta. Nunca pide
// permiso; si falla, se intenta de nuevo al abrir la app. Devuelve de quién quedó: "mine", o "caros"
// si es el de Caro, que no se toca. Sin respuesta del servidor no se sabe: undefined.
export async function keepSubscribed(browser: PushBrowser): Promise<"mine" | "caros" | undefined> {
  if (!mayBeSubscribed(browser)) return undefined;
  const key = await api.pushKey();
  if (!key.ok || !key.data.publicKey) return undefined;
  const found = await browser.subscription(key.data.publicKey).catch(() => null);
  if (!found?.sameKey) return undefined;
  const saved = await api.savePushSubscription(found.current);
  if (saved.ok) return "mine";
  return saved.error === "device_taken" ? "caros" : undefined;
}

// Este dispositivo deja de recibir avisos. El servidor lo borra en el próximo envío, cuando el
// servicio de push le dice que ya no existe.
export async function forgetDevice(browser: PushBrowser): Promise<void> {
  if (mayBeSubscribed(browser)) await browser.unsubscribe().catch(() => undefined);
}
