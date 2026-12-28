import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

const source = readFileSync(new URL("../public/sw.js", import.meta.url), "utf8");
const origin = "https://caro.example";

// Corre el service worker con un `self` falso y devuelve cómo dispararle un evento.
function load(windows: { url: string; focus: () => unknown; postMessage: () => void }[] = []) {
  const handlers: Record<string, (event: unknown) => void> = {};
  const self = {
    location: { origin },
    registration: { showNotification: vi.fn(async () => {}) },
    clients: { matchAll: async () => windows, openWindow: vi.fn(async () => {}) },
    addEventListener: (type: string, handler: (event: unknown) => void) => {
      handlers[type] = handler;
    },
  };
  new Function("self", source)(self);
  const fire = async (type: string, event: object) => {
    let done: Promise<unknown> | undefined;
    handlers[type]?.({ ...event, waitUntil: (work: Promise<unknown>) => (done = work) });
    await done;
  };
  return { self, fire };
}

const click = (url?: string) => ({ notification: { close: () => {}, data: { url } } });

describe("service worker de los avisos", () => {
  it("muestra el aviso y guarda a dónde lleva", async () => {
    const { self, fire } = load();
    const payload = { title: "Caro movió tu cita", body: "Ahora es el martes", url: "/mis-citas" };
    await fire("push", { data: { json: () => payload } });
    expect(self.registration.showNotification).toHaveBeenCalledWith(
      "Caro movió tu cita",
      expect.objectContaining({
        body: "Ahora es el martes",
        icon: "/icon-192.png",
        // Sin esto, Android pone el ícono del navegador.
        badge: "/badge-96.png",
        data: { url: "/mis-citas" },
      }),
    );
  });

  it("al tocarlo abre esa página; sin dirección o con una de otro sitio, el inicio", async () => {
    const { self, fire } = load();
    await fire("notificationclick", click("/mis-citas"));
    await fire("notificationclick", click());
    await fire("notificationclick", click("https://otro.example/x"));
    expect(self.clients.openWindow.mock.calls).toEqual([
      [`${origin}/mis-citas`],
      [`${origin}/`],
      [`${origin}/`],
    ]);
  });

  it("si la página ya está abierta, la enfoca y le dice que se actualice", async () => {
    const page = { url: `${origin}/mis-citas`, focus: vi.fn(), postMessage: vi.fn() };
    const { self, fire } = load([page]);
    await fire("notificationclick", click("/mis-citas"));
    expect(page.focus).toHaveBeenCalled();
    expect(page.postMessage).toHaveBeenCalledWith({ type: "notice-opened" });
    expect(self.clients.openWindow).not.toHaveBeenCalled();
  });
});
