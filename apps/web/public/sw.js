/* global self, URL */
// Service worker de los avisos push, de Caro (RF18) y de las clientas (RF24). Solo muestra los
// avisos y abre su página al tocarlos: no guarda nada en caché.

self.addEventListener("push", (event) => {
  // El servidor envía { title, body, url } (PushPayload en @caro/shared).
  let payload;
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { body: event.data ? event.data.text() : "" };
  }
  // Siempre se muestra un aviso: el navegador lo exige por cada push recibido.
  event.waitUntil(
    self.registration.showNotification(payload.title || "Caro Restrepo Nails", {
      body: payload.body || "",
      icon: "/icon-192.png",
      // La silueta del colibrí para la barra de estado: sin ella, Android pone el ícono del navegador.
      badge: "/badge-96.png",
      lang: "es-CO",
      data: { url: payload.url || "/" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || "/", self.location.origin);
  // Solo direcciones del mismo sitio.
  const target = url.origin === self.location.origin ? url.href : self.location.origin + "/";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      const open = windows.find((client) => client.url === target);
      if (!open) return self.clients.openWindow(target);
      // Ya estaba abierta, con los datos de antes: que los vuelva a pedir.
      open.postMessage({ type: "notice-opened" });
      return open.focus();
    }),
  );
});
