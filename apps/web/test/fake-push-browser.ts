import { vi } from "vitest";
import type { PushBrowser, PushSupport } from "../src/lib/push";

export const device = {
  endpoint: "https://fcm.googleapis.com/fcm/send/abc",
  expirationTime: null,
  keys: { p256dh: "BNcRdre", auth: "tBHItJI" },
};

// Navegador falso: qué soporta, el permiso y la suscripción actual.
export function fakeBrowser({
  support = "ready",
  permission = "default",
  subscribed = false,
  subscribeFails = false,
  otherKey = false,
}: {
  support?: PushSupport;
  permission?: NotificationPermission;
  subscribed?: boolean;
  subscribeFails?: boolean;
  // La suscripción del navegador se hizo con otra clave del servidor.
  otherKey?: boolean;
} = {}) {
  const state = { permission, subscription: subscribed ? device : null };
  const browser: PushBrowser = {
    support: () => support,
    permission: () => state.permission,
    subscription: vi.fn(async () =>
      state.subscription ? { current: state.subscription, sameKey: !otherKey } : null,
    ),
    subscribe: vi.fn(async () => {
      if (subscribeFails) {
        state.permission = "denied";
        throw new Error("permiso denegado");
      }
      state.permission = "granted";
      state.subscription = device;
      return device;
    }),
    unsubscribe: vi.fn(async () => {
      state.subscription = null;
    }),
  };
  return browser;
}
