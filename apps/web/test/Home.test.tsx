// @vitest-environment happy-dom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Home } from "../src/components/Home";
import { device, fakeBrowser } from "./fake-push-browser";

const ana = { id: "u1", name: "Ana María", phone: "+573001234567", role: "client" };

// Un miércoles a las 9 de la mañana en Bogotá.
const clock = () => new Date("2026-12-30T09:00:00-05:00");

// Responde según la ruta: la sesión actual, el resultado de salir y las citas (`day`: las de Caro
// hoy; `mine`: las próximas de la clienta).
function mockApi({
  me,
  logout,
  day = [],
  mine = [],
}: {
  me: Response;
  logout?: Response;
  day?: unknown[];
  mine?: unknown[];
}) {
  const fetchMock = vi.fn((path: string) =>
    Promise.resolve(
      path === "/api/auth/me"
        ? me.clone()
        : path === "/api/appointments"
          ? json(200, { upcoming: mine, history: [] })
          : path.startsWith("/api/admin/agenda")
            ? json(200, { appointments: day, exceptions: [] })
            : (logout ?? new Response(null, { status: 204 })),
    ),
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
  delete document.documentElement.dataset.session;
});

describe("Home", () => {
  it("sin sesión muestra los enlaces para crear cuenta e ingresar", async () => {
    mockApi({ me: json(401, { error: "unauthorized" }) });
    render(<Home clock={clock} />);

    expect(await screen.findByRole("link", { name: "Crear cuenta" })).toHaveProperty(
      "href",
      expect.stringContaining("/registro"),
    );
    expect(screen.getByRole("link", { name: "Ingresar" })).toBeTruthy();
  });

  it("después de borrar la cuenta avisa que se borró", async () => {
    window.history.replaceState(null, "", "/?cuenta=borrada");
    mockApi({ me: json(401, { error: "unauthorized" }) });
    render(<Home clock={clock} />);

    expect((await screen.findByRole("status")).textContent).toBe("Tu cuenta fue borrada.");
    expect(screen.getByRole("link", { name: "Crear cuenta" })).toBeTruthy();
    window.history.replaceState(null, "", "/");
  });

  it("sin ese aviso en la dirección no dice nada de borrar", async () => {
    mockApi({ me: json(401, { error: "unauthorized" }) });
    render(<Home clock={clock} />);
    await screen.findByRole("link", { name: "Crear cuenta" });
    expect(screen.queryByText("Tu cuenta fue borrada.")).toBeNull();
  });

  it("con sesión saluda y, al salir bien, vuelve a mostrar los enlaces", async () => {
    const fetchMock = mockApi({ me: json(200, { user: ana }) });
    render(<Home clock={clock} />);

    expect(await screen.findByRole("heading", { name: "Buenos días, Ana" })).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Salir" }));

    expect(await screen.findByRole("link", { name: "Ingresar" })).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/auth/logout",
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("sin sesión ofrece reservar y ver los servicios", async () => {
    mockApi({ me: json(401, { error: "unauthorized" }) });
    render(<Home clock={clock} />);
    await screen.findByRole("link", { name: "Crear cuenta" });
    expect(screen.getByRole("heading", { name: "Un espacio para ti" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Reservar cita" }).getAttribute("href")).toBe(
      "/reservar",
    );
    expect(screen.getByRole("link", { name: "Ver servicios y precios" }).getAttribute("href")).toBe(
      "/servicios",
    );
  });

  it("a Caro la saluda, le resume el día y la lleva a su panel", async () => {
    const today = {
      date: "2026-12-30",
      time: "23:59",
      status: "scheduled",
      client: { id: "c1", name: "Daniela Cardona", phone: null },
    };
    mockApi({
      me: json(200, { user: { ...ana, name: "Caro Restrepo", role: "admin" } }),
      day: [today],
    });
    render(<Home clock={clock} />);

    expect(await screen.findByRole("heading", { name: "Buenos días, Caro" })).toBeTruthy();
    expect(
      await screen.findByText("Hoy tienes 1 cita. Es Daniela, a las 11:59 p. m."),
    ).toBeTruthy();
    const links = {
      "Ver mi agenda": "/admin/agenda",
      Clientas: "/admin/clientas",
      Servicios: "/admin/servicios",
      Horario: "/admin/horario",
      "Mi cuenta": "/admin/cuenta",
    };
    for (const [name, href] of Object.entries(links)) {
      expect(screen.getByRole("link", { name }).getAttribute("href")).toBe(href);
    }
  });

  it("a Caro no le ofrece reservar, ver precios ni tener citas: ella no se agenda a sí misma", async () => {
    mockApi({ me: json(200, { user: { ...ana, role: "admin" } }) });
    render(<Home clock={clock} />);
    await screen.findByRole("link", { name: "Ver mi agenda" });
    expect(screen.queryByRole("link", { name: "Reservar cita" })).toBeNull();
    expect(screen.queryByRole("link", { name: /precios/ })).toBeNull();
    expect(screen.queryByRole("link", { name: /Mis citas/ })).toBeNull();
  });

  it("si el resumen del día no carga, Caro igual tiene su panel", async () => {
    vi.stubGlobal("fetch", (path: string) =>
      Promise.resolve(
        path === "/api/auth/me"
          ? json(200, { user: { ...ana, role: "admin" } })
          : json(500, { error: "internal_error" }),
      ),
    );
    render(<Home clock={clock} />);
    expect(await screen.findByText("Tu agenda te espera.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Ver mi agenda" })).toBeTruthy();
  });

  it("a una clienta le adelanta su próxima cita, que lleva a Mis citas, y le ofrece reservar, precios y su cuenta", async () => {
    mockApi({ me: json(200, { user: ana }), mine: [{ date: "2027-01-02", time: "10:00" }] });
    render(<Home clock={clock} />);
    const next = await screen.findByRole("link", { name: "Tu próxima cita es en 3 días" });
    expect(next.getAttribute("href")).toBe("/mis-citas");
    expect(screen.getByRole("link", { name: "Reservar cita" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Servicios y precios" }).getAttribute("href")).toBe(
      "/servicios",
    );
    expect(screen.getByRole("link", { name: "Mi cuenta" }).getAttribute("href")).toBe("/mi-cuenta");
  });

  it("recuerda que hay sesión para la próxima visita y lo olvida al salir", async () => {
    mockApi({ me: json(200, { user: ana }) });
    render(<Home clock={clock} />);
    const out = await screen.findByRole("button", { name: "Salir" });
    expect(localStorage.getItem("session")).toBe("1");
    expect(document.documentElement.dataset.session).toBe("");

    await userEvent.click(out);
    await screen.findByRole("link", { name: "Ingresar" });
    expect(localStorage.getItem("session")).toBeNull();
    expect(document.documentElement.dataset.session).toBeUndefined();
  });

  it("a una clienta no le muestra el enlace al panel", async () => {
    mockApi({ me: json(200, { user: ana }) });
    render(<Home clock={clock} />);

    await screen.findByRole("heading", { name: "Buenos días, Ana" });
    for (const name of ["Ver mi agenda", "Clientas", "Servicios", "Horario"]) {
      expect(screen.queryByRole("link", { name })).toBeNull();
    }
  });

  it("con sesión muestra el enlace a Mis citas", async () => {
    mockApi({ me: json(200, { user: ana }) });
    render(<Home clock={clock} />);

    expect((await screen.findByRole("link", { name: "Mis citas" })).getAttribute("href")).toBe(
      "/mis-citas",
    );
  });

  it("si la salida falla, avisa y mantiene la sesión a la vista", async () => {
    mockApi({ me: json(200, { user: ana }), logout: json(500, { error: "internal_error" }) });
    render(<Home clock={clock} />);

    await userEvent.click(await screen.findByRole("button", { name: "Salir" }));

    expect((await screen.findByRole("alert")).textContent).toBe(
      "No pudimos cerrar tu sesión. Inténtalo de nuevo.",
    );
    expect(screen.getByRole("heading", { name: "Buenos días, Ana" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Ingresar" })).toBeNull();
  });
});

describe("Home: novedades y avisos de una clienta", () => {
  // La sesión y las rutas de los avisos push, según método y ruta.
  function mockRoutes(me: unknown, save = () => new Response(null, { status: 204 })) {
    const fetchMock = vi.fn((path: string, init?: RequestInit) => {
      const key = `${init?.method ?? "GET"} ${path}`;
      if (key === "GET /api/auth/me") return Promise.resolve(json(200, me));
      if (key.startsWith("GET /api/admin/agenda"))
        return Promise.resolve(json(200, { appointments: [], exceptions: [] }));
      if (key === "GET /api/appointments")
        return Promise.resolve(json(200, { upcoming: [], history: [] }));
      if (key === "GET /api/push/key") return Promise.resolve(json(200, { publicKey: "clave" }));
      if (key === "PUT /api/push/subscription") return Promise.resolve(save());
      return Promise.resolve(new Response(null, { status: 204 }));
    });
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
  }
  const saved = (fetchMock: ReturnType<typeof mockRoutes>) =>
    fetchMock.mock.calls.filter(([path, init]) => path === "/api/push/subscription" && init);

  it("«Mis citas» dice cuántas novedades hay sin ver", async () => {
    mockRoutes({ user: ana, unreadNotices: 2 });
    render(<Home clock={clock} />);
    expect(await screen.findByRole("link", { name: /^Mis citas ?, ?2 novedades$/ })).toBeTruthy();

    cleanup();
    mockRoutes({ user: ana, unreadNotices: 1 });
    render(<Home clock={clock} />);
    expect(await screen.findByRole("link", { name: /^Mis citas ?, ?1 novedad$/ })).toBeTruthy();

    cleanup();
    mockRoutes({ user: ana, unreadNotices: 0 });
    render(<Home clock={clock} />);
    expect(await screen.findByRole("link", { name: "Mis citas" })).toBeTruthy();
  });

  it("si este dispositivo ya tenía los avisos, lo vuelve a anotar a su nombre", async () => {
    const fetchMock = mockRoutes({ user: ana, unreadNotices: 0 });
    render(
      <Home clock={clock} browser={fakeBrowser({ permission: "granted", subscribed: true })} />,
    );
    await vi.waitFor(() => expect(saved(fetchMock)).toHaveLength(1));
    expect(JSON.parse(String(saved(fetchMock)[0]?.[1]?.body))).toEqual(device);
  });

  it("si nunca los activó, no pide permiso ni pregunta nada", async () => {
    const fetchMock = mockRoutes({ user: ana, unreadNotices: 0 });
    const browser = fakeBrowser();
    render(<Home clock={clock} browser={browser} />);
    await screen.findByRole("link", { name: "Mis citas" });
    expect(browser.subscribe).not.toHaveBeenCalled();
    expect(browser.subscription).not.toHaveBeenCalled();
    expect(fetchMock.mock.calls.some(([path]) => path.startsWith("/api/push"))).toBe(false);
  });

  it("si es el celular de Caro, al salir la clienta los avisos de Caro siguen", async () => {
    const fetchMock = mockRoutes({ user: ana, unreadNotices: 0 }, () =>
      json(409, { error: "device_taken" }),
    );
    const caros = fakeBrowser({ permission: "granted", subscribed: true });
    render(<Home clock={clock} browser={caros} />);
    await vi.waitFor(() => expect(saved(fetchMock)).toHaveLength(1));

    await userEvent.click(screen.getByRole("button", { name: "Salir" }));
    await screen.findByRole("link", { name: "Ingresar" });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(caros.unsubscribe).not.toHaveBeenCalled();
  });

  it("si no se supo de quién era el dispositivo, al salir pregunta otra vez y, sin respuesta, no lo toca", async () => {
    let answers = [json(500, { error: "internal_error" }), json(500, { error: "internal_error" })];
    mockRoutes({ user: ana, unreadNotices: 0 }, () => answers.shift() ?? json(500, {}));
    const unknown = fakeBrowser({ permission: "granted", subscribed: true });
    render(<Home clock={clock} browser={unknown} />);
    await userEvent.click(await screen.findByRole("button", { name: "Salir" }));
    await screen.findByRole("link", { name: "Ingresar" });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(unknown.unsubscribe).not.toHaveBeenCalled();

    cleanup();
    answers = [json(500, { error: "internal_error" }), new Response(null, { status: 204 })];
    const hers = fakeBrowser({ permission: "granted", subscribed: true });
    render(<Home clock={clock} browser={hers} />);
    await userEvent.click(await screen.findByRole("button", { name: "Salir" }));
    await vi.waitFor(() => expect(hers.unsubscribe).toHaveBeenCalled());
  });

  it("al salir, este dispositivo deja de recibir los avisos de la clienta; los de Caro siguen", async () => {
    mockRoutes({ user: ana, unreadNotices: 0 });
    const hers = fakeBrowser({ permission: "granted", subscribed: true });
    render(<Home clock={clock} browser={hers} />);
    await userEvent.click(await screen.findByRole("button", { name: "Salir" }));
    await vi.waitFor(() => expect(hers.unsubscribe).toHaveBeenCalled());

    cleanup();
    mockRoutes({ user: { ...ana, role: "admin" }, unreadNotices: 0 });
    const caros = fakeBrowser({ permission: "granted", subscribed: true });
    render(<Home clock={clock} browser={caros} />);
    await userEvent.click(await screen.findByRole("button", { name: "Salir" }));
    await screen.findByRole("link", { name: "Ingresar" });
    expect(caros.unsubscribe).not.toHaveBeenCalled();
  });
});
