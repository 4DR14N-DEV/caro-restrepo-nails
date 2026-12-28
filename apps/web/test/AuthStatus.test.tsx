// @vitest-environment happy-dom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AuthStatus } from "../src/components/AuthStatus";
import { device, fakeBrowser } from "./fake-push-browser";

const ana = { id: "u1", name: "Ana María", phone: "+573001234567", role: "client" };

// Responde según la ruta: la sesión actual y el resultado de salir.
function mockApi({ me, logout }: { me: Response; logout?: Response }) {
  const fetchMock = vi.fn((path: string) =>
    Promise.resolve(
      path === "/api/auth/me" ? me.clone() : (logout ?? new Response(null, { status: 204 })),
    ),
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("AuthStatus", () => {
  it("sin sesión muestra los enlaces para crear cuenta e ingresar", async () => {
    mockApi({ me: json(401, { error: "unauthorized" }) });
    render(<AuthStatus />);

    expect(await screen.findByRole("link", { name: "Crear cuenta" })).toHaveProperty(
      "href",
      expect.stringContaining("/registro"),
    );
    expect(screen.getByRole("link", { name: "Ingresar" })).toBeTruthy();
  });

  it("después de borrar la cuenta avisa que se borró", async () => {
    window.history.replaceState(null, "", "/?cuenta=borrada");
    mockApi({ me: json(401, { error: "unauthorized" }) });
    render(<AuthStatus />);

    expect((await screen.findByRole("status")).textContent).toBe("Tu cuenta fue borrada.");
    expect(screen.getByRole("link", { name: "Crear cuenta" })).toBeTruthy();
    window.history.replaceState(null, "", "/");
  });

  it("sin ese aviso en la dirección no dice nada de borrar", async () => {
    mockApi({ me: json(401, { error: "unauthorized" }) });
    render(<AuthStatus />);
    await screen.findByRole("link", { name: "Crear cuenta" });
    expect(screen.queryByText("Tu cuenta fue borrada.")).toBeNull();
  });

  it("con sesión saluda y, al salir bien, vuelve a mostrar los enlaces", async () => {
    const fetchMock = mockApi({ me: json(200, { user: ana }) });
    render(<AuthStatus />);

    expect(await screen.findByText("Ana María")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Salir" }));

    expect(await screen.findByRole("link", { name: "Ingresar" })).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/auth/logout",
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("a Caro (admin) le muestra el enlace al panel de servicios", async () => {
    mockApi({ me: json(200, { user: { ...ana, name: "Caro Restrepo", role: "admin" } }) });
    render(<AuthStatus />);

    expect(
      (await screen.findByRole("link", { name: "Administrar servicios" })).getAttribute("href"),
    ).toBe("/admin/servicios");
    expect(screen.getByRole("link", { name: "Ver agenda" }).getAttribute("href")).toBe(
      "/admin/agenda",
    );
    expect(screen.getByRole("link", { name: "Horario y reglas" }).getAttribute("href")).toBe(
      "/admin/horario",
    );
    expect(screen.getByRole("link", { name: "Clientas" }).getAttribute("href")).toBe(
      "/admin/clientas",
    );
    expect(screen.getByRole("heading", { name: "Avisos de citas" })).toBeTruthy();
    // Ella no se agenda a sí misma; su contraseña la cambia en «Mi cuenta».
    expect(screen.queryByRole("link", { name: /Mis citas/ })).toBeNull();
    expect(screen.getByRole("link", { name: "Mi cuenta" }).getAttribute("href")).toBe("/mi-cuenta");
  });

  it("a una clienta no le muestra el enlace al panel", async () => {
    mockApi({ me: json(200, { user: ana }) });
    render(<AuthStatus />);

    await screen.findByText("Ana María");
    expect(screen.queryByRole("link", { name: "Administrar servicios" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Ver agenda" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Horario y reglas" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Clientas" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Avisos de citas" })).toBeNull();
  });

  it("con sesión muestra el enlace a Mis citas", async () => {
    mockApi({ me: json(200, { user: ana }) });
    render(<AuthStatus />);

    expect((await screen.findByRole("link", { name: "Mis citas" })).getAttribute("href")).toBe(
      "/mis-citas",
    );
  });

  it("si la salida falla, avisa y mantiene la sesión a la vista", async () => {
    mockApi({ me: json(200, { user: ana }), logout: json(500, { error: "internal_error" }) });
    render(<AuthStatus />);

    await userEvent.click(await screen.findByRole("button", { name: "Salir" }));

    expect((await screen.findByRole("alert")).textContent).toBe(
      "No pudimos cerrar tu sesión. Inténtalo de nuevo.",
    );
    expect(screen.getByText("Ana María")).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Ingresar" })).toBeNull();
  });
});

describe("AuthStatus: novedades y avisos de una clienta", () => {
  // La sesión y las rutas de los avisos push, según método y ruta.
  function mockRoutes(me: unknown, save = () => new Response(null, { status: 204 })) {
    const fetchMock = vi.fn((path: string, init?: RequestInit) => {
      const key = `${init?.method ?? "GET"} ${path}`;
      if (key === "GET /api/auth/me") return Promise.resolve(json(200, me));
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
    render(<AuthStatus />);
    expect(await screen.findByRole("link", { name: "Mis citas, 2 novedades" })).toBeTruthy();

    cleanup();
    mockRoutes({ user: ana, unreadNotices: 1 });
    render(<AuthStatus />);
    expect(await screen.findByRole("link", { name: "Mis citas, 1 novedad" })).toBeTruthy();

    cleanup();
    mockRoutes({ user: ana, unreadNotices: 0 });
    render(<AuthStatus />);
    expect(await screen.findByRole("link", { name: "Mis citas" })).toBeTruthy();
  });

  it("si este dispositivo ya tenía los avisos, lo vuelve a anotar a su nombre", async () => {
    const fetchMock = mockRoutes({ user: ana, unreadNotices: 0 });
    render(<AuthStatus browser={fakeBrowser({ permission: "granted", subscribed: true })} />);
    await vi.waitFor(() => expect(saved(fetchMock)).toHaveLength(1));
    expect(JSON.parse(String(saved(fetchMock)[0]?.[1]?.body))).toEqual(device);
  });

  it("si nunca los activó, no pide permiso ni pregunta nada", async () => {
    const fetchMock = mockRoutes({ user: ana, unreadNotices: 0 });
    const browser = fakeBrowser();
    render(<AuthStatus browser={browser} />);
    await screen.findByRole("link", { name: "Mis citas" });
    expect(browser.subscribe).not.toHaveBeenCalled();
    expect(browser.subscription).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("si es el celular de Caro, al salir la clienta los avisos de Caro siguen", async () => {
    const fetchMock = mockRoutes({ user: ana, unreadNotices: 0 }, () =>
      json(409, { error: "device_taken" }),
    );
    const caros = fakeBrowser({ permission: "granted", subscribed: true });
    render(<AuthStatus browser={caros} />);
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
    render(<AuthStatus browser={unknown} />);
    await userEvent.click(await screen.findByRole("button", { name: "Salir" }));
    await screen.findByRole("link", { name: "Ingresar" });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(unknown.unsubscribe).not.toHaveBeenCalled();

    cleanup();
    answers = [json(500, { error: "internal_error" }), new Response(null, { status: 204 })];
    const hers = fakeBrowser({ permission: "granted", subscribed: true });
    render(<AuthStatus browser={hers} />);
    await userEvent.click(await screen.findByRole("button", { name: "Salir" }));
    await vi.waitFor(() => expect(hers.unsubscribe).toHaveBeenCalled());
  });

  it("al salir, este dispositivo deja de recibir los avisos de la clienta; los de Caro siguen", async () => {
    mockRoutes({ user: ana, unreadNotices: 0 });
    const hers = fakeBrowser({ permission: "granted", subscribed: true });
    render(<AuthStatus browser={hers} />);
    await userEvent.click(await screen.findByRole("button", { name: "Salir" }));
    await vi.waitFor(() => expect(hers.unsubscribe).toHaveBeenCalled());

    cleanup();
    mockRoutes({ user: { ...ana, role: "admin" }, unreadNotices: 0 });
    const caros = fakeBrowser({ permission: "granted", subscribed: true });
    render(<AuthStatus browser={caros} />);
    await userEvent.click(await screen.findByRole("button", { name: "Salir" }));
    await screen.findByRole("link", { name: "Ingresar" });
    expect(caros.unsubscribe).not.toHaveBeenCalled();
  });
});
