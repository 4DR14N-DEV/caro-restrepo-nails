import type { PushPayload } from "@caro/shared";
import { vi } from "vitest";
import type { PushResult, PushService, PushTarget } from "../../src/push/sender.js";

// Servicio de push falso: guarda lo que se envió a cada dispositivo. `result` decide qué
// responde el servicio de push.
export function fakePush(result: (target: PushTarget) => Promise<PushResult> = async () => "sent") {
  const sent: { endpoint: string; payload: PushPayload }[] = [];
  const push: PushService = {
    publicKey: "clave-publica",
    send: vi.fn(async (target: PushTarget, payload: string) => {
      const outcome = await result(target);
      sent.push({ endpoint: target.endpoint, payload: JSON.parse(payload) as PushPayload });
      return outcome;
    }),
  };
  return { push, sent };
}
