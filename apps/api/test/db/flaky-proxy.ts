import net from "node:net";
import { testDatabaseUrl } from "./helpers.js";

// Intermediario entre la app y Postgres para simular fallas de red:
// - "pass": deja pasar todo.
// - "drop": corta la conexión apenas la app manda algo (una conexión que murió sin avisar).
// - "mute": recibe lo que manda la app y nunca responde.
type Mode = "pass" | "drop" | "mute";

export async function flakyProxy() {
  const target = new URL(testDatabaseUrl());
  const sockets = new Set<net.Socket>();
  let mode: Mode = "pass";

  const server = net.createServer((client) => {
    const upstream = net.connect(Number(target.port || 5432), target.hostname);
    for (const socket of [client, upstream]) {
      sockets.add(socket);
      socket.on("error", () => {});
      socket.on("close", () => {
        sockets.delete(socket);
        client.destroy();
        upstream.destroy();
      });
    }
    client.on("data", (chunk) => {
      if (mode === "drop") client.resetAndDestroy();
      else if (mode === "pass") upstream.write(chunk);
    });
    upstream.on("data", (chunk) => client.write(chunk));
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));

  const url = new URL(target);
  url.hostname = "127.0.0.1";
  url.port = String((server.address() as net.AddressInfo).port);

  return {
    url: url.toString(),
    set(next: Mode) {
      mode = next;
    },
    // Corta ya todas las conexiones abiertas, estén en uso o no.
    cut() {
      for (const socket of sockets) socket.destroy();
    },
    async close() {
      for (const socket of sockets) socket.destroy();
      await new Promise((resolve) => server.close(resolve));
    },
  };
}
