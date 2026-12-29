// @vitest-environment happy-dom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MyAppointments } from "../src/components/MyAppointments";

const ana = { id: "u1", name: "Ana María", phone: "+573001234567", role: "client" };
const base = {
  services: ["Retiro"],
  durationMinutes: 30,
  totalPriceCop: 15000,
  canCancel: false,
  canReschedule: false,
  googleCalendarUrl: null,
};
const monday = {
  ...base,
  id: "a1",
  date: "2026-11-23",
  time: "09:00",
  services: ["Retiro", "Semipermanente manos"],
  durationMinutes: 90,
  totalPriceCop: 55000,
  state: "upcoming",
  canCancel: true,
  canReschedule: true,
  googleCalendarUrl: "https://calendar.google.com/calendar/render?monday",
};
const list = {
  upcoming: [monday],
  history: [
    { ...base, id: "a2", date: "2026-11-19", time: "13:00", state: "past" },
    { ...base, id: "a3", date: "2026-11-12", time: "10:00", state: "no_show" },
    { ...base, id: "a4", date: "2026-11-11", time: "10:00", state: "cancelled" },
    { ...base, id: "a5", date: "2026-11-10", time: "10:00", state: "completed" },
  ],
};

const json = (status: number, body: unknown) =>
  Promise.resolve(new Response(JSON.stringify(body), { status }));

type Handler = (url: URL, init?: RequestInit) => Promise<Response>;

// Responde según el método y la ruta; cada ruta puede tener varias respuestas en orden y,
// después de la última, repite la última.
function mockApi(routes: Record<string, Handler | Handler[]>) {
  const used: Record<string, number> = {};
  const fetchMock = vi.fn((path: string, init?: RequestInit) => {
    const url = new URL(path, "http://localhost");
    const key = `${init?.method ?? "GET"} ${url.pathname}`;
    // Sin novedades, salvo que el test diga otra cosa.
    if (key === "GET /api/notices" && !routes[key]) return json(200, { notices: [] });
    const route = routes[key];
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

const calls = (fetchMock: ReturnType<typeof mockApi>, method: string, pathname: string) =>
  fetchMock.mock.calls.filter(
    ([path, init]) =>
      (init?.method ?? "GET") === method && new URL(path, "http://localhost").pathname === pathname,
  );

const signedIn = (appointments: unknown = list) => ({
  "GET /api/auth/me": () => json(200, { user: ana }),
  "GET /api/appointments": () => json(200, appointments),
});

// La tarjeta de la próxima cita.
const card = () => screen.findByRole("region", { name: "Próxima cita" });

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("MyAppointments", () => {
  it("sin sesión lleva a ingresar y vuelve a /mis-citas", async () => {
    mockApi({
      "GET /api/auth/me": () => json(401, { error: "unauthorized" }),
      "GET /api/appointments": () => json(401, { error: "unauthorized" }),
    });
    const replace = vi.spyOn(window.location, "replace").mockImplementation(() => {});
    render(<MyAppointments />);

    await vi.waitFor(() => expect(replace).toHaveBeenCalledWith("/ingreso?next=%2Fmis-citas"));
  });

  it("muestra la próxima en grande, con cuánto falta, cuándo es, servicios, duración y total", async () => {
    vi.useFakeTimers({ now: new Date("2026-11-20T12:00:00-05:00"), toFake: ["Date"] });
    mockApi(signedIn());
    render(<MyAppointments />);

    const next = await card();
    expect(next.textContent).toContain("Tu próxima cita es en3 días");
    expect(next.textContent).toContain("lunes 23 de noviembre");
    expect(next.textContent).toContain("9:00 a. m.");
    expect(next.textContent).toContain("Retiro y Semipermanente manos");
    expect(next.textContent).toContain("1 h 30 min, $55.000");
    vi.useRealTimers();
  });

  it("las citas anteriores van plegadas, cada una con su estado", async () => {
    mockApi(signedIn());
    render(<MyAppointments />);

    const summary = await screen.findByText("Ver citas anteriores");
    const history = summary.closest("details");
    expect(history?.open).toBe(false);
    const items = [...(history?.querySelectorAll("li") ?? [])].map((item) => item.textContent);
    expect(items).toEqual([
      expect.stringMatching(/19.*noviembre.*jueves.*1:00 p\. m\..*Pasada/),
      expect.stringContaining("No asistió"),
      expect.stringContaining("Cancelada"),
      expect.stringContaining("Completada"),
    ]);
    // El historial nunca ofrece cambios.
    expect(history?.querySelector("button, a")).toBeNull();
  });

  it("la próxima se puede agregar al calendario", async () => {
    mockApi(signedIn());
    render(<MyAppointments />);

    const next = within(await card());
    expect(next.getByRole("link", { name: "Agregar a Google Calendar" }).getAttribute("href")).toBe(
      monday.googleCalendarUrl,
    );
    expect(next.getByRole("link", { name: "Otro calendario" }).getAttribute("href")).toBe(
      "/api/appointments/a1/calendar.ics",
    );
  });

  it("sin citas lo dice e invita a reservar", async () => {
    mockApi(signedIn({ upcoming: [], history: [] }));
    render(<MyAppointments />);

    expect(await screen.findByRole("heading", { name: "Todavía no tienes citas" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Reservar cita" }).getAttribute("href")).toBe(
      "/reservar",
    );
    expect(screen.queryByText("Ver citas anteriores")).toBeNull();
  });

  it("si falla la carga, avisa, tranquiliza y permite reintentar", async () => {
    mockApi({
      "GET /api/auth/me": () => json(200, { user: ana }),
      "GET /api/appointments": [
        () => json(500, { error: "internal_error" }),
        () => json(200, list),
      ],
    });
    render(<MyAppointments />);

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("No pudimos cargar tus citas");
    expect(alert.textContent).toContain("Siguen guardadas.");
    await userEvent.click(screen.getByRole("button", { name: "Intentar de nuevo" }));
    expect(await card()).toBeTruthy();
  });

  it("sin internet lo dice con esas palabras", async () => {
    vi.stubGlobal("fetch", () => Promise.reject(new TypeError("Failed to fetch")));
    render(<MyAppointments />);
    expect((await screen.findByRole("alert")).textContent).toContain("No hay internet");
  });
});

describe("MyAppointments: qué se puede cambiar", () => {
  it("muestra Reprogramar y Cancelar solo cuando se permiten", async () => {
    const show = async (over: object) => {
      cleanup();
      mockApi(signedIn({ upcoming: [{ ...monday, ...over }], history: [] }));
      render(<MyAppointments />);
      return within(await card());
    };

    const both = await show({});
    expect(both.getByRole("button", { name: "Reprogramar" })).toBeTruthy();
    expect(both.getByRole("button", { name: "Cancelar" })).toBeTruthy();
    expect(both.queryByText(/Para cambios/)).toBeNull();

    const cancelOnly = await show({ canReschedule: false });
    expect(cancelOnly.queryByRole("button", { name: "Reprogramar" })).toBeNull();
    expect(cancelOnly.getByRole("button", { name: "Cancelar" })).toBeTruthy();
    expect(cancelOnly.getByText(/Para cambios/)).toBeTruthy();

    const none = await show({ canReschedule: false, canCancel: false });
    expect(none.queryByRole("button")).toBeNull();
    expect(none.getByRole("link", { name: "escríbele a Caro" }).getAttribute("href")).toMatch(
      /^https:\/\/wa\.me\//,
    );
  });

  it("las que siguen también se cambian, desde su propia hoja", async () => {
    const later = { ...monday, id: "a6", date: "2026-11-30", canReschedule: false };
    const fetchMock = mockApi({
      ...signedIn({ upcoming: [monday, later], history: [] }),
      "POST /api/appointments/a6/cancel": () =>
        json(200, { appointment: { ...later, state: "cancelled" }, caroWhatsapp: null }),
    });
    render(<MyAppointments />);

    const after = within(await screen.findByRole("region", { name: "Después" }));
    expect(after.getAllByRole("listitem")).toHaveLength(1);
    await userEvent.click(after.getByRole("button", { name: "Cambiar" }));
    const sheet = within(screen.getByRole("dialog", { name: "Tu cita" }));
    expect(sheet.queryByRole("button", { name: "Reprogramar" })).toBeNull();
    await userEvent.click(sheet.getByRole("button", { name: "Cancelar" }));
    await userEvent.click(screen.getByRole("button", { name: "Sí, cancelar" }));

    await vi.waitFor(() =>
      expect(calls(fetchMock, "POST", "/api/appointments/a6/cancel")).toHaveLength(1),
    );
    expect((await screen.findByRole("status")).textContent).toContain("Tu cita quedó cancelada.");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("cancelar pide confirmación en una hoja; «No» vuelve sin cancelar", async () => {
    const fetchMock = mockApi(signedIn());
    render(<MyAppointments />);

    await userEvent.click(within(await card()).getByRole("button", { name: "Cancelar" }));
    expect(screen.getByRole("dialog", { name: "¿Cancelar tu cita?" })).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "No, la conservo" }));

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(calls(fetchMock, "POST", "/api/appointments/a1/cancel")).toHaveLength(0);
  });

  it("al cancelar, lo confirma, ofrece avisar a Caro y recarga la lista", async () => {
    const fetchMock = mockApi({
      "GET /api/auth/me": () => json(200, { user: ana }),
      "GET /api/appointments": [
        () => json(200, list),
        () => json(200, { upcoming: [], history: [{ ...monday, state: "cancelled" }] }),
      ],
      "POST /api/appointments/a1/cancel": () =>
        json(200, {
          appointment: {
            ...monday,
            state: "cancelled",
            canCancel: false,
            canReschedule: false,
            googleCalendarUrl: null,
          },
          caroWhatsapp: "+573007445676",
        }),
    });
    render(<MyAppointments />);

    await userEvent.click(within(await card()).getByRole("button", { name: "Cancelar" }));
    await userEvent.click(screen.getByRole("button", { name: "Sí, cancelar" }));

    const done = await screen.findByRole("status");
    expect(done.textContent).toContain("Tu cita quedó cancelada.");
    // El evento del calendario no se borra solo.
    expect(done.textContent).toContain("Si la agregaste a tu calendario, bórrala de ahí.");
    expect(within(done).queryByRole("link", { name: "Agregar a Google Calendar" })).toBeNull();
    expect(
      within(done).getByRole("link", { name: "Avisarle a Caro por WhatsApp" }).getAttribute("href"),
    ).toBe(
      "https://wa.me/573007445676?text=" +
        encodeURIComponent(
          "Hola Caro, soy Ana María. Cancelé mi cita de Retiro y Semipermanente manos del lunes 23 de noviembre a las 9:00 a. m.",
        ),
    );
    await vi.waitFor(() => expect(calls(fetchMock, "GET", "/api/appointments")).toHaveLength(2));
    expect(await screen.findByRole("heading", { name: "No tienes citas próximas" })).toBeTruthy();
  });

  it("si ya no se puede cancelar, lo avisa y recarga la lista", async () => {
    const message = "Ya no se puede cancelar esta cita. Escríbele a Caro por WhatsApp.";
    const fetchMock = mockApi({
      ...signedIn(),
      "POST /api/appointments/a1/cancel": () =>
        json(409, { error: "cancel_too_late", fields: { form: message } }),
    });
    render(<MyAppointments />);

    await userEvent.click(within(await card()).getByRole("button", { name: "Cancelar" }));
    await userEvent.click(screen.getByRole("button", { name: "Sí, cancelar" }));

    expect((await screen.findByRole("alert")).textContent).toBe(message);
    await vi.waitFor(() => expect(calls(fetchMock, "GET", "/api/appointments")).toHaveLength(2));
  });

  it("reprogramar: día → hora → confirmar, y ofrece avisar a Caro", async () => {
    const moved = {
      ...monday,
      date: "2026-11-24",
      time: "15:00",
      googleCalendarUrl: "https://calendar.google.com/calendar/render?tuesday",
    };
    const fetchMock = mockApi({
      ...signedIn(),
      "GET /api/booking/days": () => json(200, { days: ["2026-11-23", "2026-11-24"] }),
      "GET /api/appointments/a1/times": () => json(200, { times: ["10:00", "15:00"] }),
      "PATCH /api/appointments/a1": () =>
        json(200, { appointment: moved, caroWhatsapp: "+573007445676" }),
    });
    render(<MyAppointments />);

    await userEvent.click(within(await card()).getByRole("button", { name: "Reprogramar" }));
    await userEvent.click(await screen.findByRole("button", { name: "martes 24 de noviembre" }));
    const [timesCall] = calls(fetchMock, "GET", "/api/appointments/a1/times");
    expect(new URL(String(timesCall?.[0]), "http://localhost").searchParams.get("date")).toBe(
      "2026-11-24",
    );
    await userEvent.click(await screen.findByRole("button", { name: "3:00 p. m." }));
    await userEvent.click(screen.getByRole("button", { name: "Confirmar cambio" }));

    const [patch] = calls(fetchMock, "PATCH", "/api/appointments/a1");
    expect(JSON.parse(String(patch?.[1]?.body))).toEqual({ date: "2026-11-24", time: "15:00" });
    const done = await screen.findByRole("status");
    expect(done.textContent).toContain(
      "Tu cita quedó para el martes 24 de noviembre a las 3:00 p. m.",
    );
    // El evento viejo no se mueve solo: se avisa y se ofrece el nuevo.
    expect(done.textContent).toContain(
      "Si ya la tenías en tu calendario, borra la anterior: no se mueve sola.",
    );
    expect(
      within(done).getByRole("link", { name: "Agregar a Google Calendar" }).getAttribute("href"),
    ).toBe(moved.googleCalendarUrl);
    expect(
      within(done).getByRole("link", { name: "Avisarle a Caro por WhatsApp" }).getAttribute("href"),
    ).toBe(
      "https://wa.me/573007445676?text=" +
        encodeURIComponent(
          "Hola Caro, soy Ana María. Moví mi cita de Retiro y Semipermanente manos del lunes 23 de noviembre a las 9:00 a. m. al martes 24 de noviembre a las 3:00 p. m.",
        ),
    );
  });

  it("después de reprogramar se cierra el formulario y vuelven los botones", async () => {
    const moved = { ...monday, date: "2026-11-24", time: "15:00" };
    mockApi({
      "GET /api/auth/me": () => json(200, { user: ana }),
      "GET /api/appointments": [
        () => json(200, list),
        () => json(200, { ...list, upcoming: [moved] }),
      ],
      "GET /api/booking/days": () => json(200, { days: ["2026-11-24"] }),
      "GET /api/appointments/a1/times": () => json(200, { times: ["15:00"] }),
      "PATCH /api/appointments/a1": () => json(200, { appointment: moved, caroWhatsapp: null }),
    });
    render(<MyAppointments />);

    await userEvent.click(within(await card()).getByRole("button", { name: "Reprogramar" }));
    await userEvent.click(await screen.findByRole("button", { name: "martes 24 de noviembre" }));
    await userEvent.click(await screen.findByRole("button", { name: "3:00 p. m." }));
    await userEvent.click(screen.getByRole("button", { name: "Confirmar cambio" }));

    const done = await screen.findByRole("status");
    expect(done.textContent).not.toContain("..");
    expect(within(await card()).getByRole("button", { name: "Reprogramar" })).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("si ya no se puede reprogramar, lo avisa y cierra el formulario", async () => {
    const message = "Ya no se puede reprogramar esta cita. Escríbele a Caro por WhatsApp.";
    mockApi({
      ...signedIn(),
      "GET /api/booking/days": () => json(200, { days: ["2026-11-24"] }),
      "GET /api/appointments/a1/times": () =>
        json(409, { error: "reschedule_too_late", fields: { form: message } }),
    });
    render(<MyAppointments />);

    await userEvent.click(within(await card()).getByRole("button", { name: "Reprogramar" }));
    await userEvent.click(await screen.findByRole("button", { name: "martes 24 de noviembre" }));

    expect((await screen.findByRole("alert")).textContent).toBe(message);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("si la hora nueva ya no está, lo avisa y recarga las horas", async () => {
    const fetchMock = mockApi({
      ...signedIn(),
      "GET /api/booking/days": () => json(200, { days: ["2026-11-24"] }),
      "GET /api/appointments/a1/times": [
        () => json(200, { times: ["10:00", "15:00"] }),
        () => json(200, { times: ["10:00"] }),
      ],
      "PATCH /api/appointments/a1": () =>
        json(409, {
          error: "slot_taken",
          fields: { time: "Esa hora ya no está disponible. Elige otra." },
        }),
    });
    render(<MyAppointments />);

    await userEvent.click(within(await card()).getByRole("button", { name: "Reprogramar" }));
    await userEvent.click(await screen.findByRole("button", { name: "martes 24 de noviembre" }));
    await userEvent.click(await screen.findByRole("button", { name: "3:00 p. m." }));
    await userEvent.click(screen.getByRole("button", { name: "Confirmar cambio" }));

    expect((await screen.findByRole("alert")).textContent).toBe(
      "Esa hora ya no está disponible. Elige otra.",
    );
    await vi.waitFor(() =>
      expect(calls(fetchMock, "GET", "/api/appointments/a1/times")).toHaveLength(2),
    );
    await vi.waitFor(() => expect(screen.queryByRole("button", { name: "3:00 p. m." })).toBeNull());
  });
});

describe("MyAppointments: novedades", () => {
  const notice = (id: string, title: string, unread: boolean) => ({
    id,
    title,
    body: "Es el martes 24 de noviembre a las 10:00 a. m.",
    date: "2026-11-20",
    unread,
  });
  const news = [
    notice("n2", "Caro movió tu cita", true),
    notice("n1", "Caro te agendó una cita", false),
  ];

  it("las nuevas se ven y quedan como vistas; las anteriores, plegadas", async () => {
    const fetchMock = mockApi({
      ...signedIn(),
      "GET /api/notices": () => json(200, { notices: news }),
      "POST /api/notices/read": () => json(200, null),
    });
    render(<MyAppointments />);

    const region = await screen.findByRole("region", { name: "Novedades" });
    expect(within(region).getAllByRole("listitem")).toHaveLength(1);
    expect(region.textContent).toContain("Caro movió tu cita");
    expect(region.textContent).toMatch(/Es el martes 24 de noviembre a las 10:00\sa\.\sm\./);
    expect(region.textContent).toContain("vie 20 nov");
    await vi.waitFor(() => expect(calls(fetchMock, "POST", "/api/notices/read")).toHaveLength(1));
    const [read] = calls(fetchMock, "POST", "/api/notices/read");
    expect(JSON.parse(String(read?.[1]?.body))).toEqual({ upTo: "n2" });

    const older = screen.getByText("Novedades anteriores").closest("details");
    expect(older?.open).toBe(false);
    expect(older?.textContent).toContain("Caro te agendó una cita");
  });

  it("si ya las vio todas no hay sección ni se marca nada; si no hay, nada", async () => {
    const fetchMock = mockApi({
      ...signedIn(),
      "GET /api/notices": () => json(200, { notices: [news[1]] }),
    });
    render(<MyAppointments />);
    expect(await screen.findByText("Novedades anteriores")).toBeTruthy();
    expect(screen.queryByRole("region", { name: "Novedades" })).toBeNull();
    expect(calls(fetchMock, "POST", "/api/notices/read")).toHaveLength(0);

    cleanup();
    mockApi(signedIn());
    render(<MyAppointments />);
    await screen.findByRole("region", { name: "Próxima cita" });
    expect(screen.queryByText("Novedades anteriores")).toBeNull();
  });

  it("si las novedades no cargan, las citas se ven igual", async () => {
    mockApi({
      ...signedIn(),
      "GET /api/notices": () => json(500, { error: "internal_error" }),
    });
    render(<MyAppointments />);
    expect(await screen.findByRole("region", { name: "Próxima cita" })).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("al tocar un aviso con la página abierta, se actualiza", async () => {
    const serviceWorker = new EventTarget();
    Object.defineProperty(navigator, "serviceWorker", { value: serviceWorker, configurable: true });
    const fetchMock = mockApi({
      ...signedIn(),
      "GET /api/notices": [
        () => json(200, { notices: [] }),
        () => json(200, { notices: [news[0]] }),
      ],
      "POST /api/notices/read": () => json(200, null),
    });
    render(<MyAppointments />);
    await screen.findByRole("region", { name: "Próxima cita" });

    serviceWorker.dispatchEvent(new MessageEvent("message", { data: { type: "notice-opened" } }));

    expect(await screen.findByRole("region", { name: "Novedades" })).toBeTruthy();
    expect(calls(fetchMock, "GET", "/api/appointments")).toHaveLength(2);
    Reflect.deleteProperty(navigator, "serviceWorker");
  });

  it("a Caro la lleva a su cuenta: ella no tiene citas propias", async () => {
    mockApi({
      ...signedIn(),
      "GET /api/auth/me": () => json(200, { user: { ...ana, role: "admin" }, unreadNotices: 0 }),
    });
    const replace = vi.spyOn(window.location, "replace").mockImplementation(() => {});
    render(<MyAppointments />);
    await vi.waitFor(() => expect(replace).toHaveBeenCalledWith("/admin/cuenta"));
    expect(screen.queryByRole("region", { name: "Próxima cita" })).toBeNull();
  });
});
