import type { ClientRow } from "@caro/shared";

const plain = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

// Buscar una clienta por nombre (sin fijarse en tildes ni mayúsculas) o por celular, con o sin
// espacios. Desde tres números se mira el celular: con menos, coinciden casi todas.
export function findClients(clients: readonly ClientRow[], query: string): ClientRow[] {
  const text = plain(query.trim());
  if (!text) return [...clients];
  const digits = query.replace(/\D/g, "");
  return clients.filter(
    ({ name, phone }) =>
      plain(name).includes(text) || (digits.length >= 3 && phone.includes(digits)),
  );
}

// Las que vinieron hace menos, primero.
export const lastSeen = (clients: readonly ClientRow[], count: number): ClientRow[] =>
  clients
    .filter(({ lastVisit }) => lastVisit)
    .sort((a, b) => (b.lastVisit ?? "").localeCompare(a.lastVisit ?? ""))
    .slice(0, count);
