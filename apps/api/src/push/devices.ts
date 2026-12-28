import { eq } from "drizzle-orm";
import type { Database } from "../db/client.js";
import { pushSubscriptions } from "../db/schema.js";
import { deviceColumns, type Device } from "./notify.js";

// Saca todos los dispositivos de una cuenta y los devuelve, para enviarles un último aviso.
export async function dropDevices(tx: Pick<Database, "delete">, userId: string): Promise<Device[]> {
  return tx
    .delete(pushSubscriptions)
    .where(eq(pushSubscriptions.userId, userId))
    .returning(deviceColumns);
}
