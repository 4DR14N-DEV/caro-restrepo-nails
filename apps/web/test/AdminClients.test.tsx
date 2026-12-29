// @vitest-environment happy-dom
import { addDays, bogotaDate } from "@caro/shared";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AdminClients } from "../src/components/AdminClients";
import { screenIs } from "./agenda-api";

const json = (status: number, body: unknown) =>
  Promise.resolve(new Response(JSON.stringify(body), { status }));

type Handler = (body: unknown) => Promise<Response>;

// Responde según método y ruta; guarda cada pedido para revisarlo.
function mockApi(handlers: Record<string, Handler>) {
  const sent: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn((path: string, init: RequestInit) => {
      const route = `${init.method} ${path}`;
      sent.push(route);
      const handler = handlers[route];
      if (!handler) throw new Error(`Ruta no esperada: ${route}`);
      return handler(init.body ? JSON.parse(String(init.body)) : undefined);
    }),
  );
  return sent;
}

const today = bogotaDate(new Date());

const ana = {
  id: "c1",
  name: "Ana María",
  phone: "+573001234567",
  registeredOn: "2026-10-05",
  upcoming: 2,
  next: { date: addDays(today, 1), time: "09:00" },
  lastVisit: "2026-11-02",
};
const marta = {
  id: "c2",
  name: "Marta",
  phone: "+573105551234",
  registeredOn: "2026-11-20",
  upcoming: 1,
  next: { date: today, time: "14:00" },
  lastVisit: null,
};
const luisa = {
  id: "c3",
  name: "Luisa",
  phone: "+573009876543",
  registeredOn: "2026-11-21",
  upcoming: 0,
  next: null,
  lastVisit: null,
};
const loaded = () => json(200, { clients: [ana, marta, luisa] });

const visit = {
  id: "a1",
  date: "2027-01-05",
  time: "13:00",
  services: ["Retiro", "Press on"],
};
const upcoming = {
  "GET /api/admin/clients/c1/appointments": () => json(200, { appointments: [visit] }),
  "GET /api/admin/clients/c2/appointments": () => json(200, { appointments: [] }),
};

const names = () =>
  screen.getAllByRole("listitem").map((row) => row.querySelector(".text-lg")?.textContent);

// Abre la ficha de una clienta, en el celular.
async function openFile(name: string) {
  await userEvent.click(await screen.findByRole("button", { name: new RegExp(name) }));
  return within(await screen.findByRole("article", { name }));
}

beforeEach(() => screenIs("phone"));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("AdminClients: acceso", () => {
  it("sin sesión pide ingresar y vuelve a clientas", async () => {
    mockApi({ "GET /api/admin/clients/list": () => json(401, { error: "unauthorized" }) });
    render(<AdminClients />);

    expect((await screen.findByRole("link", { name: "Ingresar" })).getAttribute("href")).toBe(
      "/ingreso?next=%2Fadmin%2Fclientas",
    );
  });

  it("con una cuenta que no es admin avisa que es solo para Caro", async () => {
    mockApi({ "GET /api/admin/clients/list": () => json(403, { error: "forbidden" }) });
    render(<AdminClients />);
    expect(await screen.findByText("Esta página es solo para Caro.")).toBeTruthy();
  });

  it("si falla la carga permite reintentar", async () => {
    let calls = 0;
    mockApi({
      "GET /api/admin/clients/list": () => (++calls === 1 ? json(500, { error: "x" }) : loaded()),
    });
    render(<AdminClients />);
    await userEvent.click(await screen.findByRole("button", { name: "Intentar de nuevo" }));
    expect(await screen.findByText("Ana María")).toBeTruthy();
  });
});

describe("AdminClients: lista", () => {
  it("muestra cada clienta con su próxima cita, y cuántas son", async () => {
    mockApi({ "GET /api/admin/clients/list": loaded });
    render(<AdminClients />);
    await screen.findByText("3 en total");
    expect(screen.getAllByRole("listitem").map((row) => row.textContent)).toEqual([
      expect.stringMatching(/Ana MaríaPróxima: mañana, 9:00\sa\.\sm\./),
      expect.stringMatching(/MartaPróxima: hoy, 2:00\sp\.\sm\./),
      expect.stringContaining("LuisaSin citas próximas"),
    ]);
  });

  it("filtra por nombre (sin mayúsculas ni tildes) o por celular, y las que tienen cita", async () => {
    mockApi({ "GET /api/admin/clients/list": loaded });
    render(<AdminClients />);
    const filter = await screen.findByLabelText("Buscar por nombre o celular");

    await userEvent.type(filter, "maria");
    expect(names()).toEqual(["Ana María"]);
    await userEvent.clear(filter);
    await userEvent.type(filter, "310 555");
    expect(names()).toEqual(["Marta"]);
    await userEvent.clear(filter);
    await userEvent.type(filter, "zz");
    expect(screen.getByText("No hay clientas con ese nombre o celular.")).toBeTruthy();

    await userEvent.clear(filter);
    await userEvent.click(screen.getByRole("button", { name: "Con cita" }));
    expect(names()).toEqual(["Ana María", "Marta"]);
  });

  it("sin clientas lo dice", async () => {
    mockApi({ "GET /api/admin/clients/list": () => json(200, { clients: [] }) });
    render(<AdminClients />);
    expect(await screen.findByRole("heading", { name: "Todavía no hay clientas" })).toBeTruthy();
  });
});

describe("AdminClients: ficha", () => {
  it("escribirle, llamarla, agendarle y sus próximas citas; volver regresa a la lista", async () => {
    mockApi({ "GET /api/admin/clients/list": loaded, ...upcoming });
    const back = vi.spyOn(window.history, "back").mockImplementation(() => {});
    render(<AdminClients />);
    const file = await openFile("Ana María");

    const href = (name: string | RegExp) => file.getByRole("link", { name }).getAttribute("href");
    expect(href("WhatsApp")).toBe(
      `https://wa.me/573001234567?text=${encodeURIComponent("Hola Ana María, soy Caro.")}`,
    );
    expect(href("Llamar")).toBe("tel:+573001234567");
    expect(href("Agendar")).toBe("/admin/agenda?clienta=c1");
    const next = await file.findByRole("link", { name: /Retiro y Press on/ });
    expect(next.textContent).toMatch(/5 eneRetiro y Press onmartes, 1:00 p\. m\./);
    expect(next.getAttribute("href")).toBe("/admin/agenda?dia=2027-01-05");
    expect(
      file.getByText(
        "Clienta desde el 5 de octubre de 2026. Vino por última vez el 2 de noviembre de 2026.",
      ),
    ).toBeTruthy();
    // En el celular la ficha reemplaza a la lista; el botón de volver del equipo también sirve.
    expect(screen.queryByLabelText("Buscar por nombre o celular")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Clientas" }));
    expect(back).toHaveBeenCalledTimes(1);
    window.dispatchEvent(new PopStateEvent("popstate", { state: null }));
    expect(await screen.findByLabelText("Buscar por nombre o celular")).toBeTruthy();
  });

  it("en el computador va al lado de la lista, con la primera abierta", async () => {
    screenIs("wide");
    mockApi({ "GET /api/admin/clients/list": loaded, ...upcoming });
    render(<AdminClients />);
    expect(await screen.findByRole("article", { name: "Ana María" })).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: /Marta/ }));
    const file = within(await screen.findByRole("article", { name: "Marta" }));
    expect(await file.findByText("No tiene ninguna.")).toBeTruthy();
    expect(names()).toHaveLength(3);
  });
});

describe("AdminClients: contraseña nueva", () => {
  const generate = async (name: string) => {
    const file = await openFile(name);
    await userEvent.click(file.getByRole("button", { name: "Generar contraseña nueva" }));
    return file;
  };
  const confirm = () => userEvent.click(screen.getByRole("button", { name: "Sí, generar" }));

  it("pide confirmar; al generar muestra la clave una vez con el botón de WhatsApp", async () => {
    const sent = mockApi({
      "GET /api/admin/clients/list": loaded,
      ...upcoming,
      "POST /api/admin/clients/c1/password": () =>
        json(200, {
          client: { id: "c1", name: "Ana María", phone: "+573001234567" },
          password: "k7m2q9rt4x",
        }),
    });
    render(<AdminClients />);
    const file = await generate("Ana María");
    expect(screen.getByRole("dialog").textContent).toContain(
      "La contraseña actual de Ana María deja de servir",
    );
    await userEvent.click(screen.getByRole("button", { name: "No" }));
    expect(sent.some((route) => route.startsWith("POST"))).toBe(false);

    await userEvent.click(file.getByRole("button", { name: "Generar contraseña nueva" }));
    await confirm();
    const done = within(await screen.findByRole("status"));
    expect(done.getByText("k7m2q9rt4x")).toBeTruthy();
    expect(done.getByText("Solo se muestra esta vez.")).toBeTruthy();
    expect(done.getByRole("link", { name: "Enviar por WhatsApp" }).getAttribute("href")).toBe(
      `https://wa.me/573001234567?text=${encodeURIComponent(
        'Hola Ana María, soy Caro. Tu nueva contraseña es k7m2q9rt4x. Ingresa con tu celular y esta contraseña; puedes cambiarla en "Mi cuenta".',
      )}`,
    );
  });

  it("si la clienta ya no está, lo dice y recarga la lista", async () => {
    let lists = 0;
    mockApi({
      "GET /api/admin/clients/list": () =>
        ++lists === 1 ? loaded() : json(200, { clients: [ana, luisa] }),
      ...upcoming,
      "POST /api/admin/clients/c2/password": () => json(404, { error: "not_found" }),
    });
    render(<AdminClients />);
    await generate("Marta");
    await confirm();
    expect((await screen.findByRole("alert")).textContent).toBe(
      "Esa clienta ya no está disponible.",
    );
    await vi.waitFor(() => expect(screen.getByText("2 en total")).toBeTruthy());
    expect(names()).toEqual(["Ana María", "Luisa"]);
  });

  it("si la sesión venció, pide ingresar", async () => {
    mockApi({
      "GET /api/admin/clients/list": loaded,
      ...upcoming,
      "POST /api/admin/clients/c2/password": () => json(401, { error: "unauthorized" }),
    });
    render(<AdminClients />);
    await generate("Marta");
    await confirm();
    expect(await screen.findByRole("link", { name: "Ingresar" })).toBeTruthy();
  });
});
