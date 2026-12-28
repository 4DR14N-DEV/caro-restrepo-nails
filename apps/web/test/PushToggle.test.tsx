// @vitest-environment happy-dom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PushToggle } from "../src/components/PushToggle";
import { device, fakeBrowser } from "./fake-push-browser";

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

// Responde según la ruta; cada respuesta se puede cambiar por test.
function mockApi(routes: Partial<Record<string, Response>> = {}) {
  const fetchMock = vi.fn((path: string, init?: RequestInit) => {
    const key = `${init?.method ?? "GET"} ${path}`;
    const defaults: Record<string, Response> = {
      "GET /api/push/key": json(200, { publicKey: "clave-publica" }),
      "PUT /api/push/subscription": new Response(null, { status: 204 }),
      "POST /api/push/subscription/delete": new Response(null, { status: 204 }),
    };
    const response = routes[key] ?? defaults[key];
    return Promise.resolve(response ? response.clone() : json(404, { error: "not_found" }));
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const calls = (fetchMock: ReturnType<typeof mockApi>, key: string) =>
  fetchMock.mock.calls.filter(([path, init]) => `${init?.method ?? "GET"} ${path}` === key);

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("PushToggle", () => {
  it("activa los avisos en este dispositivo y guarda la suscripción", async () => {
    const fetchMock = mockApi();
    const browser = fakeBrowser();
    render(<PushToggle browser={browser} />);

    await userEvent.click(
      await screen.findByRole("button", { name: "Activar avisos en este dispositivo" }),
    );

    expect(browser.subscribe).toHaveBeenCalledWith("clave-publica");
    const [saved] = calls(fetchMock, "PUT /api/push/subscription");
    expect(JSON.parse(String(saved?.[1]?.body))).toEqual(device);
    expect(await screen.findByText("Los avisos están activos en este dispositivo.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Desactivar avisos" })).toBeTruthy();
  });

  it("si ya estaban activos, lo muestra y vuelve a guardar la suscripción", async () => {
    const fetchMock = mockApi();
    render(<PushToggle browser={fakeBrowser({ permission: "granted", subscribed: true })} />);

    expect(await screen.findByText("Los avisos están activos en este dispositivo.")).toBeTruthy();
    expect(calls(fetchMock, "PUT /api/push/subscription")).toHaveLength(1);
  });

  it("si al cargar no puede volver a guardarla, no dice que están activos", async () => {
    mockApi({ "PUT /api/push/subscription": json(500, { error: "internal_error" }) });
    render(<PushToggle browser={fakeBrowser({ permission: "granted", subscribed: true })} />);

    expect((await screen.findByRole("alert")).textContent).toBe(
      "No pudimos confirmar los avisos en este dispositivo. Actívalos otra vez.",
    );
    expect(screen.queryByText("Los avisos están activos en este dispositivo.")).toBeNull();
    expect(screen.getByRole("button", { name: "Activar avisos en este dispositivo" })).toBeTruthy();
  });

  it("revisa la suscripción con la clave actual del servidor", async () => {
    mockApi();
    const browser = fakeBrowser({ permission: "granted", subscribed: true });
    render(<PushToggle browser={browser} />);

    await screen.findByText("Los avisos están activos en este dispositivo.");
    expect(browser.subscription).toHaveBeenCalledWith("clave-publica");
  });

  it("si la suscripción es de otra clave, la borra del servidor y del navegador", async () => {
    const fetchMock = mockApi();
    const browser = fakeBrowser({ permission: "granted", subscribed: true, otherKey: true });
    render(<PushToggle browser={browser} />);

    expect(
      await screen.findByRole("button", { name: "Activar avisos en este dispositivo" }),
    ).toBeTruthy();
    const [deleted] = calls(fetchMock, "POST /api/push/subscription/delete");
    expect(JSON.parse(String(deleted?.[1]?.body))).toEqual({ endpoint: device.endpoint });
    expect(browser.unsubscribe).toHaveBeenCalled();
    expect(calls(fetchMock, "PUT /api/push/subscription")).toHaveLength(0);
  });

  it("desactivar borra la suscripción del servidor y del navegador", async () => {
    const fetchMock = mockApi();
    const browser = fakeBrowser({ permission: "granted", subscribed: true });
    render(<PushToggle browser={browser} />);

    await userEvent.click(await screen.findByRole("button", { name: "Desactivar avisos" }));

    const [deleted] = calls(fetchMock, "POST /api/push/subscription/delete");
    expect(JSON.parse(String(deleted?.[1]?.body))).toEqual({ endpoint: device.endpoint });
    expect(browser.unsubscribe).toHaveBeenCalled();
    expect(
      await screen.findByRole("button", { name: "Activar avisos en este dispositivo" }),
    ).toBeTruthy();
  });

  it("si el servidor no puede borrarla, avisa y la deja activa en el navegador", async () => {
    mockApi({ "POST /api/push/subscription/delete": json(500, { error: "internal_error" }) });
    const browser = fakeBrowser({ permission: "granted", subscribed: true });
    render(<PushToggle browser={browser} />);

    await userEvent.click(await screen.findByRole("button", { name: "Desactivar avisos" }));

    expect((await screen.findByRole("alert")).textContent).toBe(
      "No pudimos desactivar los avisos. Inténtalo de nuevo.",
    );
    expect(browser.unsubscribe).not.toHaveBeenCalled();
  });

  it("si el servidor no la guarda, avisa y deja el botón para intentar otra vez", async () => {
    mockApi({ "PUT /api/push/subscription": json(500, { error: "internal_error" }) });
    render(<PushToggle browser={fakeBrowser()} />);

    await userEvent.click(
      await screen.findByRole("button", { name: "Activar avisos en este dispositivo" }),
    );

    expect((await screen.findByRole("alert")).textContent).toBe(
      "No pudimos activar los avisos. Inténtalo de nuevo.",
    );
    expect(screen.getByRole("button", { name: "Activar avisos en este dispositivo" })).toBeTruthy();
  });

  it("si Caro no da permiso, explica cómo desbloquearlos", async () => {
    mockApi();
    render(<PushToggle browser={fakeBrowser({ subscribeFails: true })} />);

    await userEvent.click(
      await screen.findByRole("button", { name: "Activar avisos en este dispositivo" }),
    );

    expect(
      await screen.findByText(
        "Los avisos están bloqueados en este navegador. Permítelos en los ajustes del sitio para activarlos.",
      ),
    ).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Activar avisos en este dispositivo" })).toBeNull();
  });

  it("con el permiso ya bloqueado no ofrece el botón", async () => {
    mockApi();
    render(<PushToggle browser={fakeBrowser({ permission: "denied" })} />);
    expect(
      await screen.findByText(
        "Los avisos están bloqueados en este navegador. Permítelos en los ajustes del sitio para activarlos.",
      ),
    ).toBeTruthy();
  });

  it("en iPhone sin instalar explica cómo agregarla a la pantalla de inicio", async () => {
    const fetchMock = mockApi();
    render(<PushToggle browser={fakeBrowser({ support: "ios-install" })} />);
    expect(
      await screen.findByText(
        'Para recibir avisos en iPhone (iOS 16.4 o más nuevo), abre esta página en Safari, toca Compartir y luego "Agregar a pantalla de inicio". Después ábrela desde ese ícono y activa los avisos.',
      ),
    ).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("un navegador sin avisos push lo dice", async () => {
    mockApi();
    render(<PushToggle browser={fakeBrowser({ support: "unsupported" })} />);
    expect(await screen.findByText("Este navegador no puede recibir avisos.")).toBeTruthy();
  });

  it("sin claves en el servidor dice que no están configurados", async () => {
    mockApi({ "GET /api/push/key": json(200, { publicKey: null }) });
    render(<PushToggle browser={fakeBrowser()} />);
    expect(await screen.findByText("Los avisos todavía no están configurados.")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("si no puede consultar el servidor, avisa", async () => {
    mockApi({ "GET /api/push/key": json(500, { error: "internal_error" }) });
    render(<PushToggle browser={fakeBrowser()} />);
    expect((await screen.findByRole("alert")).textContent).toBe(
      "No pudimos revisar los avisos. Recarga la página.",
    );
  });
});

describe("PushToggle para una clienta", () => {
  it("dice qué le avisa y se activa igual que en el panel", async () => {
    const fetchMock = mockApi();
    render(<PushToggle audience="client" browser={fakeBrowser()} />);

    expect(
      await screen.findByText(
        "Te avisamos si Caro agenda, mueve o cancela una cita tuya, y el día antes te la recordamos.",
      ),
    ).toBeTruthy();
    await userEvent.click(
      screen.getByRole("button", { name: "Activar avisos en este dispositivo" }),
    );
    expect(await screen.findByRole("button", { name: "Desactivar avisos" })).toBeTruthy();
    expect(calls(fetchMock, "PUT /api/push/subscription")).toHaveLength(1);
  });

  it("si el navegador no puede, o no hay claves, no muestra nada: tiene la lista de novedades", async () => {
    mockApi({ "GET /api/push/key": json(200, { publicKey: null }) });
    const { container } = render(
      <PushToggle audience="client" browser={fakeBrowser({ support: "unsupported" })} />,
    );
    await vi.waitFor(() => expect(container.textContent).toBe(""));

    cleanup();
    const second = render(<PushToggle audience="client" browser={fakeBrowser()} />);
    await vi.waitFor(() => expect(second.container.textContent).toBe(""));
  });

  it("como ofrecimiento solo aparece si los puede activar", async () => {
    const fetchMock = mockApi();
    const on = fakeBrowser({ permission: "granted", subscribed: true });
    const { container } = render(<PushToggle audience="client" offer browser={on} />);
    await vi.waitFor(() => expect(calls(fetchMock, "PUT /api/push/subscription")).toHaveLength(1));
    expect(container.textContent).toBe("");

    cleanup();
    render(<PushToggle audience="client" offer browser={fakeBrowser()} />);
    await userEvent.click(
      await screen.findByRole("button", { name: "Activar avisos en este dispositivo" }),
    );
    // Después de tocarlo sí confirma que quedaron activos.
    expect(await screen.findByText("Los avisos están activos en este dispositivo.")).toBeTruthy();
  });

  it("en el celular de Caro no los toma solo: los ofrece como apagados, sin error", async () => {
    mockApi({ "PUT /api/push/subscription": json(409, { error: "device_taken" }) });
    const caros = fakeBrowser({ permission: "granted", subscribed: true });
    render(<PushToggle audience="client" browser={caros} />);
    expect(
      await screen.findByRole("button", { name: "Activar avisos en este dispositivo" }),
    ).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(caros.unsubscribe).not.toHaveBeenCalled();
  });

  it("en iPhone sin instalar, después de reservar explica cómo recibirlos", async () => {
    mockApi();
    render(
      <PushToggle audience="client" offer browser={fakeBrowser({ support: "ios-install" })} />,
    );
    expect(await screen.findByText(/Agregar a pantalla de inicio/)).toBeTruthy();
  });
});
