import { afterEach, expect } from "vitest";

// Una conexión atiende una consulta a la vez. Lanzar dos juntas dentro de una transacción hoy
// solo da un aviso, pero `pg` 9 lo va a rechazar: si pasa en cualquier test, ese test falla.
const overlaps: string[] = [];
process.on("warning", ({ message }) => {
  if (message.includes("already executing a query")) overlaps.push(message);
});

afterEach(async () => {
  await new Promise((resolve) => setImmediate(resolve));
  expect(overlaps.splice(0), "dos consultas a la vez por la misma conexión").toEqual([]);
});
