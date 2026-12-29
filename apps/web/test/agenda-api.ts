import { vi } from "vitest";

// Lo que comparten los tests de la agenda de Caro: el día, la API falsa y las respuestas de base.

export const TODAY = "2026-11-23"; // lunes
// Hoy a las 10:00 en Bogotá (UTC−5).
export const clock = () => new Date(`${TODAY}T10:00:00-05:00`);

export const ana = { id: "c1", name: "Ana María", phone: "+573001234567" };
export const luisa = { id: "c2", name: "Luisa", phone: "+573009876543" };

export const item = (values: Record<string, unknown> = {}) => ({
  id: "a1",
  date: TODAY,
  time: "09:00",
  services: ["Retiro", "Semipermanente manos"],
  serviceIds: ["s3", "s1"],
  durationMinutes: 90,
  totalPriceCop: 55000,
  status: "scheduled",
  client: ana,
  canMark: true,
  canCancel: true,
  ...values,
});

export const exception = (values: Record<string, unknown> = {}) => ({
  id: "e1",
  date: TODAY,
  kind: "break",
  from: "13:00",
  to: "14:00",
  allDay: false,
  reason: null,
  ...values,
});

// De lunes a sábado, de 9 a 7.
export const settings = {
  hours: [1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, opensAt: "09:00", closesAt: "19:00" })),
  rules: {
    bufferMinutes: 10,
    bookingMinDays: 2,
    bookingMaxMonths: 1,
    cancelMinHours: 2,
    rescheduleMinDays: 2,
  },
};

export const json = (status: number, body: unknown) =>
  Promise.resolve(new Response(JSON.stringify(body), { status }));

export type Handler = (url: URL, init?: RequestInit) => Promise<Response>;

export const agenda =
  (appointments: unknown[] = [], exceptions: unknown[] = []) =>
  () =>
    json(200, { appointments, exceptions });

// Responde según el método y la ruta; cada ruta puede tener varias respuestas en orden y,
// después de la última, repite la última.
export function mockApi(routes: Record<string, Handler | Handler[]> = {}) {
  const used: Record<string, number> = {};
  const all: typeof routes = {
    "GET /api/admin/agenda": agenda(),
    "GET /api/admin/schedule": () => json(200, settings),
    ...routes,
  };
  const fetchMock = vi.fn((path: string, init?: RequestInit) => {
    const url = new URL(path, "http://localhost");
    const key = `${init?.method ?? "GET"} ${url.pathname}`;
    const route = all[key];
    if (!route) throw new Error(`Ruta sin respuesta en el test: ${key}`);
    const handlers = Array.isArray(route) ? route : [route];
    const handler = handlers[Math.min(used[key] ?? 0, handlers.length - 1)];
    used[key] = (used[key] ?? 0) + 1;
    if (!handler) throw new Error(`Ruta sin respuesta en el test: ${key}`);
    return handler(url, init);
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

export type FetchMock = ReturnType<typeof mockApi>;

// Los parámetros de cada pedido a una ruta, en orden.
export const queries = (fetchMock: FetchMock, pathname: string) =>
  fetchMock.mock.calls
    .map(([path]) => new URL(path, "http://localhost"))
    .filter((url) => url.pathname === pathname)
    .map((url) => Object.fromEntries(url.searchParams));

export const agendaQueries = (fetchMock: FetchMock) => queries(fetchMock, "/api/admin/agenda");

export const bodyOf = (fetchMock: FetchMock, method: string) => {
  const call = fetchMock.mock.calls.find(([, init]) => init?.method === method);
  return JSON.parse(String(call?.[1]?.body));
};

// La pantalla de un celular o la de una computadora: la semana cambia de forma.
export function screenIs(size: "phone" | "wide") {
  vi.stubGlobal("matchMedia", () => ({
    matches: size === "wide",
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
}
