// @vitest-environment happy-dom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BookingFlow } from "../src/components/BookingFlow";
import { browserPush } from "../src/lib/push";

const ana = { id: "u1", name: "Ana María", phone: "+573001234567", role: "client" };
const catalog = [
  { id: "s1", name: "Semipermanente manos", priceCop: 40000, durationMinutes: 60 },
  { id: "s2", name: "Retoque", priceCop: 60000, durationMinutes: 90 },
  { id: "s3", name: "Retiro", priceCop: 15000, durationMinutes: 30 },
];
const booked = {
  appointment: {
    id: "a1",
    date: "2026-11-23",
    time: "10:00",
    services: ["Semipermanente manos", "Retiro"],
    durationMinutes: 90,
    totalPriceCop: 55000,
    googleCalendarUrl: "https://calendar.google.com/calendar/render?action=TEMPLATE&a1",
  },
  caroWhatsapp: "+573007445676",
};

const json = (status: number, body: unknown) =>
  Promise.resolve(new Response(JSON.stringify(body), { status }));

type Handler = (url: URL, init?: RequestInit) => Promise<Response>;

// Responde según el método y la ruta; cada ruta puede tener varias respuestas en orden.
function mockApi(routes: Record<string, Handler | Handler[]>) {
  const used: Record<string, number> = {};
  const fetchMock = vi.fn((path: string, init?: RequestInit) => {
    const url = new URL(path, "http://localhost");
    const key = `${init?.method ?? "GET"} ${url.pathname}`;
    const route = routes[key];
    if (!route) throw new Error(`Ruta sin respuesta en el test: ${key}`);
    const handlers = Array.isArray(route) ? route : [route];
    // Después de la última respuesta se repite la última.
    const handler = handlers[Math.min(used[key] ?? 0, handlers.length - 1)];
    used[key] = (used[key] ?? 0) + 1;
    if (!handler) throw new Error(`Ruta sin respuesta en el test: ${key}`);
    return handler(url, init);
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const signedIn = {
  "GET /api/auth/me": () => json(200, { user: ana }),
  "GET /api/services": () => json(200, { services: catalog }),
  "GET /api/booking/days": () => json(200, { days: ["2026-11-23", "2026-11-24"] }),
};

const calls = (fetchMock: ReturnType<typeof mockApi>, pathname: string) =>
  fetchMock.mock.calls.filter(([path]) => new URL(path, "http://localhost").pathname === pathname);

// Marca dos servicios, elige el lunes 23 y espera las horas.
async function pickServicesAndDay() {
  await userEvent.click(await screen.findByRole("checkbox", { name: /Semipermanente manos/ }));
  await userEvent.click(screen.getByRole("checkbox", { name: /Retiro/ }));
  await userEvent.click(screen.getByRole("button", { name: "Elegir el día" }));
  await userEvent.click(screen.getByRole("button", { name: "lunes 23 de noviembre" }));
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  window.history.replaceState(null, "", "/");
});

describe("BookingFlow", () => {
  it("sin sesión lleva a ingresar y vuelve a /reservar", async () => {
    mockApi({ "GET /api/auth/me": () => json(401, { error: "unauthorized" }) });
    const replace = vi.spyOn(window.location, "replace").mockImplementation(() => {});
    render(<BookingFlow />);

    await vi.waitFor(() => expect(replace).toHaveBeenCalledWith("/ingreso?next=%2Freservar"));
  });

  it("con servicios elegidos en el catálogo, arranca por el día; si hay que ingresar, no se pierden", async () => {
    // El que ya no existe se ignora.
    window.history.replaceState(null, "", "/reservar?servicios=s3,borrado");
    mockApi(signedIn);
    render(<BookingFlow />);
    expect(await screen.findByRole("heading", { name: "¿Qué día vienes?" })).toBeTruthy();
    expect(screen.getByRole("status").textContent).toBe("1 servicio, 30 min, $15.000");

    cleanup();
    mockApi({ "GET /api/auth/me": () => json(401, { error: "unauthorized" }) });
    const replace = vi.spyOn(window.location, "replace").mockImplementation(() => {});
    render(<BookingFlow />);
    await vi.waitFor(() =>
      expect(replace).toHaveBeenCalledWith(
        `/ingreso?next=${encodeURIComponent("/reservar?servicios=s3,borrado")}`,
      ),
    );
  });

  it("a Caro la lleva a su agenda: ella no se agenda a sí misma", async () => {
    mockApi({
      ...signedIn,
      "GET /api/auth/me": () => json(200, { user: { ...ana, role: "admin" } }),
    });
    const replace = vi.spyOn(window.location, "replace").mockImplementation(() => {});
    render(<BookingFlow />);
    await vi.waitFor(() => expect(replace).toHaveBeenCalledWith("/admin/agenda"));
    expect(screen.queryByRole("checkbox")).toBeNull();
  });

  it("servicios → día → hora → confirmar, y ofrece avisar a Caro por WhatsApp", async () => {
    const fetchMock = mockApi({
      ...signedIn,
      "GET /api/booking/times": () => json(200, { times: ["09:00", "10:00"] }),
      "POST /api/appointments": () => json(201, booked),
    });
    render(<BookingFlow />);

    await pickServicesAndDay();
    const [timesCall] = calls(fetchMock, "/api/booking/times");
    const query = new URL(String(timesCall?.[0]), "http://localhost").searchParams;
    expect(query.get("date")).toBe("2026-11-23");
    expect(query.get("services")).toBe("s1,s3");

    await userEvent.click(await screen.findByRole("button", { name: "10:00 a. m." }));
    // El resumen fijo dice qué está por confirmar.
    expect(screen.getByRole("status").textContent).toContain(
      "lunes 23 de noviembre a las 10:00 a. m.",
    );
    expect(screen.getByRole("status").textContent).toContain("2 servicios, 1 h 30 min, $55.000");
    await userEvent.click(screen.getByRole("button", { name: "Confirmar reserva" }));

    const [bookCall] = calls(fetchMock, "/api/appointments");
    expect(JSON.parse(String(bookCall?.[1]?.body))).toEqual({
      serviceIds: ["s1", "s3"],
      date: "2026-11-23",
      time: "10:00",
    });
    expect(await screen.findByRole("heading", { name: "Nos vemos pronto" })).toBeTruthy();
    await vi.waitFor(() => expect(document.querySelector(".celebration .bird-near")).toBeTruthy());
    expect(screen.getByRole("link", { name: "Ver mis citas" }).getAttribute("href")).toBe(
      "/mis-citas",
    );
    expect(
      screen.getByRole("link", { name: "Agregar a Google Calendar" }).getAttribute("href"),
    ).toBe(booked.appointment.googleCalendarUrl);
    expect(screen.getByRole("link", { name: "Otro calendario" }).getAttribute("href")).toBe(
      "/api/appointments/a1/calendar.ics",
    );
    const whatsapp = screen.getByRole("link", { name: "Avisarle a Caro por WhatsApp" });
    expect(whatsapp.getAttribute("href")).toBe(
      "https://wa.me/573007445676?text=" +
        encodeURIComponent(
          "Hola Caro, soy Ana María. Reservé Semipermanente manos y Retiro el lunes 23 de noviembre a las 10:00 a. m.",
        ),
    );
  });

  it("después de reservar ofrece activar los avisos; antes no", async () => {
    vi.spyOn(browserPush, "support").mockReturnValue("ready");
    vi.spyOn(browserPush, "permission").mockReturnValue("default");
    vi.spyOn(browserPush, "subscription").mockResolvedValue(null);
    mockApi({
      ...signedIn,
      "GET /api/booking/times": () => json(200, { times: ["10:00"] }),
      "POST /api/appointments": () => json(201, booked),
      "GET /api/push/key": () => json(200, { publicKey: "clave" }),
    });
    render(<BookingFlow />);

    await pickServicesAndDay();
    await userEvent.click(await screen.findByRole("button", { name: "10:00 a. m." }));
    expect(screen.queryByRole("button", { name: /Activar avisos/ })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Confirmar reserva" }));

    expect(
      await screen.findByRole("button", { name: "Activar avisos en este dispositivo" }),
    ).toBeTruthy();
  });

  it("va de a un paso, y al volver no se pierde lo elegido", async () => {
    mockApi({ ...signedIn, "GET /api/booking/times": () => json(200, { times: ["10:00"] }) });
    render(<BookingFlow />);
    const next = () => screen.getByRole<HTMLButtonElement>("button", { name: "Elegir el día" });
    const title = (name: string) => screen.queryByRole("heading", { name });

    await screen.findByRole("heading", { name: "¿Qué te quieres hacer?" });
    expect(screen.getByText("Paso 1 de 3")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Atrás" })).toBeNull();
    expect(next().disabled).toBe(true);
    await userEvent.click(screen.getByRole("checkbox", { name: /Retiro/ }));
    await userEvent.click(next());

    expect(title("¿Qué te quieres hacer?")).toBeNull();
    expect(screen.getByText("Paso 2 de 3")).toBeTruthy();
    // El foco va al título nuevo: quien usa lector de pantalla se entera del cambio.
    expect(document.activeElement).toBe(title("¿Qué día vienes?"));
    // Elegir el día ya pasa a la hora.
    await userEvent.click(screen.getByRole("button", { name: "lunes 23 de noviembre" }));
    expect(title("¿A qué hora?")).toBeTruthy();
    expect(screen.getByText("Paso 3 de 3")).toBeTruthy();

    // El botón de volver del celular hace lo mismo que «Atrás».
    window.dispatchEvent(new PopStateEvent("popstate", { state: { bookingStep: "day" } }));
    await screen.findByRole("heading", { name: "¿Qué día vienes?" });
    expect(
      screen.getByRole("button", { name: "lunes 23 de noviembre" }).getAttribute("aria-pressed"),
    ).toBe("true");
    window.dispatchEvent(new PopStateEvent("popstate", { state: { bookingStep: "services" } }));
    const retiro = await screen.findByRole<HTMLInputElement>("checkbox", { name: /Retiro/ });
    expect(retiro.checked).toBe(true);
  });

  it("«Atrás» vuelve por el historial, y sin servicios nunca se queda en un paso vacío", async () => {
    mockApi(signedIn);
    const back = vi.spyOn(window.history, "back").mockImplementation(() => {});
    render(<BookingFlow />);
    await userEvent.click(await screen.findByRole("checkbox", { name: /Retiro/ }));
    await userEvent.click(screen.getByRole("button", { name: "Elegir el día" }));
    await userEvent.click(screen.getByRole("button", { name: "Atrás" }));
    expect(back).toHaveBeenCalledTimes(1);

    cleanup();
    render(<BookingFlow />);
    await screen.findByRole("heading", { name: "¿Qué te quieres hacer?" });
    window.dispatchEvent(new PopStateEvent("popstate", { state: { bookingStep: "time" } }));
    expect(await screen.findByRole("heading", { name: "¿Qué te quieres hacer?" })).toBeTruthy();
  });

  it("sin cuenta de Caro confirma igual, sin el botón de WhatsApp", async () => {
    mockApi({
      ...signedIn,
      "GET /api/booking/times": () => json(200, { times: ["10:00"] }),
      "POST /api/appointments": () => json(201, { ...booked, caroWhatsapp: null }),
    });
    render(<BookingFlow />);

    await pickServicesAndDay();
    await userEvent.click(await screen.findByRole("button", { name: "10:00 a. m." }));
    await userEvent.click(screen.getByRole("button", { name: "Confirmar reserva" }));

    expect(await screen.findByRole("heading", { name: "Nos vemos pronto" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Avisarle a Caro por WhatsApp" })).toBeNull();
  });

  it("si otra clienta ganó la hora, avisa y recarga las horas", async () => {
    const fetchMock = mockApi({
      ...signedIn,
      "GET /api/booking/times": [
        () => json(200, { times: ["09:00", "10:00"] }),
        () => json(200, { times: ["09:00"] }),
      ],
      "POST /api/appointments": () =>
        json(409, {
          error: "slot_taken",
          fields: { time: "Esa hora ya no está disponible. Elige otra." },
        }),
    });
    render(<BookingFlow />);

    await pickServicesAndDay();
    await userEvent.click(await screen.findByRole("button", { name: "10:00 a. m." }));
    await userEvent.click(screen.getByRole("button", { name: "Confirmar reserva" }));

    expect((await screen.findByRole("alert")).textContent).toBe(
      "Esa hora ya no está disponible. Elige otra.",
    );
    await vi.waitFor(() => expect(calls(fetchMock, "/api/booking/times")).toHaveLength(2));
    await vi.waitFor(() =>
      expect(screen.queryByRole("button", { name: "10:00 a. m." })).toBeNull(),
    );
    expect(await screen.findByRole("button", { name: "9:00 a. m." })).toBeTruthy();
    expect(
      screen.getByRole<HTMLButtonElement>("button", { name: "Confirmar reserva" }).disabled,
    ).toBe(true);
  });

  it("si Caro desactivó un servicio mientras tanto, lo avisa y recarga el catálogo", async () => {
    const message = "Alguno de los servicios ya no está disponible. Vuelve a elegirlos.";
    mockApi({
      ...signedIn,
      "GET /api/services": [
        () => json(200, { services: catalog }),
        () => json(200, { services: catalog.filter((service) => service.id !== "s3") }),
      ],
      "GET /api/booking/times": () => json(200, { times: ["10:00"] }),
      "POST /api/appointments": () =>
        json(409, { error: "service_unavailable", fields: { services: message } }),
    });
    render(<BookingFlow />);

    await pickServicesAndDay();
    await userEvent.click(await screen.findByRole("button", { name: "10:00 a. m." }));
    await userEvent.click(screen.getByRole("button", { name: "Confirmar reserva" }));

    expect((await screen.findByRole("alert")).textContent).toBe(message);
    await vi.waitFor(() => expect(screen.queryByRole("checkbox", { name: /Retiro/ })).toBeNull());
    expect(screen.getAllByRole("checkbox").every((box) => !(box as HTMLInputElement).checked)).toBe(
      true,
    );
  });

  it("si un servicio se desactiva mientras elige el día, lo avisa y recarga el catálogo", async () => {
    const message = "Alguno de los servicios ya no está disponible. Vuelve a elegirlos.";
    mockApi({
      ...signedIn,
      "GET /api/services": [
        () => json(200, { services: catalog }),
        () => json(200, { services: catalog.filter((service) => service.id !== "s3") }),
      ],
      "GET /api/booking/times": () =>
        json(409, { error: "service_unavailable", fields: { services: message } }),
    });
    render(<BookingFlow />);

    await pickServicesAndDay();

    expect((await screen.findByRole("alert")).textContent).toBe(message);
    await vi.waitFor(() => expect(screen.queryByRole("checkbox", { name: /Retiro/ })).toBeNull());
    expect(screen.queryByRole("button", { name: "Intentar de nuevo" })).toBeNull();
  });

  it("si se corta internet al confirmar, pide revisar Mis citas antes de reintentar", async () => {
    mockApi({
      ...signedIn,
      "GET /api/booking/times": () => json(200, { times: ["10:00"] }),
      "POST /api/appointments": () => Promise.reject(new TypeError("Failed to fetch")),
    });
    render(<BookingFlow />);

    await pickServicesAndDay();
    await userEvent.click(await screen.findByRole("button", { name: "10:00 a. m." }));
    await userEvent.click(screen.getByRole("button", { name: "Confirmar reserva" }));

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain(
      "No pudimos confirmar si tu cita quedó guardada. Revisa Mis citas antes de volver a intentarlo.",
    );
    expect(within(alert).getByRole("link", { name: "Ir a Mis citas" }).getAttribute("href")).toBe(
      "/mis-citas",
    );
  });

  it("un día sin horas libres lo dice", async () => {
    mockApi({ ...signedIn, "GET /api/booking/times": () => json(200, { times: [] }) });
    render(<BookingFlow />);

    await pickServicesAndDay();
    expect(
      await screen.findByText("No quedan horas libres este día. Prueba con otro."),
    ).toBeTruthy();
  });
});
