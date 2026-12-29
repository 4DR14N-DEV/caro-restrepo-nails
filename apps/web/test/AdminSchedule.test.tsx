// @vitest-environment happy-dom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AdminSchedule } from "../src/components/AdminSchedule";

const json = (status: number, body: unknown) =>
  Promise.resolve(new Response(JSON.stringify(body), { status }));

type Handler = (body: unknown) => Promise<Response>;

// Responde según método y ruta; guarda cada cuerpo enviado para revisarlo.
function mockApi(handlers: Record<string, Handler>) {
  const sent: { route: string; body: unknown }[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn((path: string, init: RequestInit) => {
      const route = `${init.method} ${path}`;
      const body: unknown = init.body ? JSON.parse(String(init.body)) : undefined;
      sent.push({ route, body });
      const handler = handlers[route];
      if (!handler) throw new Error(`Ruta no esperada: ${route}`);
      return handler(body);
    }),
  );
  return sent;
}

const hours = [1, 2, 3, 4, 5, 6].map((weekday) => ({
  weekday,
  opensAt: "09:00",
  closesAt: "19:00",
}));
const rules = {
  bufferMinutes: 10,
  bookingMinDays: 2,
  bookingMaxMonths: 1,
  cancelMinHours: 2,
  rescheduleMinDays: 2,
};
const loaded = () => json(200, { hours, rules });

const outsideAppointment = (id: string, date: string, time: string) => ({
  id,
  date,
  time,
  services: ["Semipermanente manos"],
  serviceIds: ["s1"],
  durationMinutes: 60,
  totalPriceCop: 45000,
  status: "scheduled",
  client: { id: "c1", name: "Ana María", phone: "+573001234567" },
  canMark: false,
  canCancel: true,
});

// Lo que dice cada fila de la semana: "Lunes a sábado9:00 a. m. a 7:00 p. m.".
const week = () =>
  within(screen.getByRole("region", { name: "Tu semana" }))
    .getAllByRole("listitem")
    .map((row) => row.textContent?.replace("Cambiar", ""));
const loadedPage = () => screen.findByRole("region", { name: "Tu semana" });
const change = (days: string) =>
  userEvent.click(screen.getByRole("button", { name: `Cambiar ${days}` }));
const sheet = () => within(screen.getByRole("dialog"));
const stepper = (name: string) => within(sheet().getByRole("group", { name }));
const click = (name: string) => userEvent.click(screen.getByRole("button", { name }));
async function times(count: number, element: () => HTMLElement) {
  for (let i = 0; i < count; i++) await userEvent.click(element());
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("AdminSchedule: acceso", () => {
  it("sin sesión pide ingresar y vuelve al horario", async () => {
    mockApi({ "GET /api/admin/schedule": () => json(401, { error: "unauthorized" }) });
    render(<AdminSchedule />);

    expect((await screen.findByRole("link", { name: "Ingresar" })).getAttribute("href")).toBe(
      "/ingreso?next=%2Fadmin%2Fhorario",
    );
  });

  it("con una cuenta que no es admin avisa que es solo para Caro", async () => {
    mockApi({ "GET /api/admin/schedule": () => json(403, { error: "forbidden" }) });
    render(<AdminSchedule />);

    expect(await screen.findByText("Esta página es solo para Caro.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Guardar" })).toBeNull();
  });

  it("si falla la carga permite reintentar", async () => {
    let calls = 0;
    mockApi({
      "GET /api/admin/schedule": () => (++calls === 1 ? json(500, { error: "x" }) : loaded()),
    });
    render(<AdminSchedule />);

    await userEvent.click(await screen.findByRole("button", { name: "Intentar de nuevo" }));
    expect(await loadedPage()).toBeTruthy();
  });
});

describe("AdminSchedule: horario", () => {
  const saturdayClosed = hours.map((d) =>
    d.weekday === 6 ? { weekday: 6, opensAt: null, closesAt: null } : d,
  );

  it("junta los días con el mismo horario, y dice cuáles no se atienden", async () => {
    mockApi({ "GET /api/admin/schedule": () => json(200, { hours: saturdayClosed, rules }) });
    render(<AdminSchedule />);
    await loadedPage();
    expect(week()).toEqual([
      "Lunes a viernes9:00 a. m. a 7:00 p. m.",
      "SábadoCerrado",
      "Domingos y festivosCerrado",
    ]);
    // Sin cambios no hay nada que guardar.
    expect(screen.queryByRole("button", { name: "Guardar" })).toBeNull();
  });

  it("cambia unos días y otros no; no se guarda hasta tocar Guardar", async () => {
    const sent = mockApi({
      "GET /api/admin/schedule": loaded,
      "PUT /api/admin/schedule": (body) => json(200, { ...(body as object), outside: [] }),
    });
    render(<AdminSchedule />);
    await loadedPage();

    // De lunes a sábado: se dejan solo miércoles y sábado, de 8:45 a 6:30.
    await change("lunes a sábado");
    for (const name of ["Lunes", "Martes", "Jueves", "Viernes"]) {
      await userEvent.click(sheet().getByRole("button", { name }));
    }
    expect(screen.getByRole("dialog", { name: "Miércoles y sábado" })).toBeTruthy();
    await userEvent.click(stepper("Abres").getByRole("button", { name: "Más temprano" }));
    await times(2, () => stepper("Cierras").getByRole("button", { name: "Más temprano" }));
    await userEvent.click(sheet().getByRole("button", { name: "Listo" }));

    expect(week()).toEqual([
      "Lunes, martes, jueves y viernes9:00 a. m. a 7:00 p. m.",
      "Miércoles y sábado8:45 a. m. a 6:30 p. m.",
      "Domingos y festivosCerrado",
    ]);
    expect(sent).toHaveLength(1);
    expect(screen.getByRole("status").textContent).toContain("Tienes cambios");
    await click("Guardar");

    expect(await screen.findByText("Horario guardado.")).toBeTruthy();
    expect(sent.at(-1)).toEqual({
      route: "PUT /api/admin/schedule",
      body: {
        hours: hours.map((d) =>
          [3, 6].includes(d.weekday) ? { ...d, opensAt: "08:45", closesAt: "18:30" } : d,
        ),
        rules,
      },
    });
    expect(screen.queryByRole("button", { name: "Guardar" })).toBeNull();
  });

  it("cerrar unos días y abrir los cerrados, que proponen de 9:00 a. m. a 7:00 p. m.", async () => {
    mockApi({ "GET /api/admin/schedule": () => json(200, { hours: saturdayClosed, rules }) });
    render(<AdminSchedule />);
    await loadedPage();
    await change("sábado");
    await userEvent.click(sheet().getByRole("button", { name: "Abrir estos días" }));
    await userEvent.click(sheet().getByRole("button", { name: "Listo" }));
    expect(week()[0]).toBe("Lunes a sábado9:00 a. m. a 7:00 p. m.");

    await change("lunes a sábado");
    await userEvent.click(sheet().getByRole("button", { name: "No atiendo estos días" }));
    await userEvent.click(sheet().getByRole("button", { name: "Listo" }));
    expect(week()[0]).toBe("Lunes a sábadoCerrado");
  });

  it("no deja cerrar antes de abrir, ni salir de los límites, ni quedarse sin días", async () => {
    mockApi({
      "GET /api/admin/schedule": () =>
        json(200, {
          hours: hours.map((d) => ({ ...d, opensAt: "08:00", closesAt: "08:15" })),
          rules,
        }),
    });
    render(<AdminSchedule />);
    await loadedPage();
    await change("lunes a sábado");
    const disabled = (group: string, name: string) =>
      stepper(group).getByRole<HTMLButtonElement>("button", { name }).disabled;
    expect(disabled("Abres", "Más temprano")).toBe(true);
    expect(disabled("Abres", "Más tarde")).toBe(true);
    expect(disabled("Cierras", "Más temprano")).toBe(true);
    for (const name of ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"]) {
      await userEvent.click(sheet().getByRole("button", { name }));
    }
    expect(sheet().getByRole<HTMLButtonElement>("button", { name: "Listo" }).disabled).toBe(true);
  });

  it("avisa las citas que quedan fuera del nuevo horario, con la lista", async () => {
    mockApi({
      "GET /api/admin/schedule": loaded,
      "PUT /api/admin/schedule": (body) =>
        json(200, {
          ...(body as object),
          outside: [
            outsideAppointment("a1", "2026-11-25", "18:00"),
            outsideAppointment("a2", "2026-11-28", "10:00"),
          ],
        }),
    });
    render(<AdminSchedule />);
    await loadedPage();
    await change("lunes a sábado");
    await userEvent.click(stepper("Cierras").getByRole("button", { name: "Más temprano" }));
    await userEvent.click(sheet().getByRole("button", { name: "Listo" }));
    await click("Guardar");

    const saved = within(await screen.findByRole("status"));
    expect(saved.getByText("Hay 2 citas agendadas fuera del nuevo horario.")).toBeTruthy();
    expect(saved.getAllByRole("listitem").map((item) => item.textContent)).toEqual([
      "miércoles 25 de noviembre a las 6:00 p. m., Ana María, Semipermanente manos",
      "sábado 28 de noviembre a las 10:00 a. m., Ana María, Semipermanente manos",
    ]);
    expect(saved.getByRole("link", { name: "Ver agenda" }).getAttribute("href")).toBe(
      "/admin/agenda",
    );
  });
});

describe("AdminSchedule: reglas", () => {
  const rule = (text: RegExp) =>
    within(screen.getByRole("region", { name: "Tus reglas" }))
      .getAllByRole("listitem")
      .find((item) => text.test(item.textContent ?? ""));

  it("se leen como frases; al tocar el valor se cambia, y Descartar vuelve atrás", async () => {
    const sent = mockApi({
      "GET /api/admin/schedule": loaded,
      "PUT /api/admin/schedule": (body) => json(200, { ...(body as object), outside: [] }),
    });
    render(<AdminSchedule />);
    await loadedPage();
    expect(rule(/reservan/)?.textContent).toBe("Tus clientas reservan con 2 días de anticipación.");
    expect(rule(/reservar hasta/)?.textContent).toBe("Pueden reservar hasta 1 mes adelante.");

    await click("2 horas");
    await click("Menos: Pueden cancelar hasta");
    expect(rule(/cancelar/)?.textContent).toContain("Pueden cancelar hasta 1 hora antes.");
    await click("Descartar");
    expect(rule(/cancelar/)?.textContent).toBe("Pueden cancelar hasta 2 horas antes.");
    expect(screen.queryByRole("button", { name: "Guardar" })).toBeNull();

    await click("2 horas");
    await click("Más: Pueden cancelar hasta");
    await click("Guardar");
    await screen.findByText("Horario guardado.");
    expect(sent.at(-1)?.body).toEqual({ hours, rules: { ...rules, cancelMinHours: 3 } });
  });

  it("un número escrito a mano se revisa antes de enviar, con el mensaje junto al campo", async () => {
    const sent = mockApi({ "GET /api/admin/schedule": loaded });
    render(<AdminSchedule />);
    await loadedPage();
    await click("10 minutos");
    const margin = screen.getByLabelText("Entre cita y cita dejas");
    await userEvent.clear(margin);
    await userEvent.type(margin, "7");
    await click("Guardar");
    // Los lectores de pantalla lo anuncian, no solo se ve.
    expect(screen.getByRole("alert").textContent).toBe(
      "El margen va de 0 a 60 minutos, en pasos de 5.",
    );
    expect(sent.map((s) => s.route)).toEqual(["GET /api/admin/schedule"]);
  });

  async function changeAndSave() {
    await loadedPage();
    await click("1 mes");
    await click("Más: Pueden reservar hasta");
    await click("Guardar");
  }

  it("si la sesión venció al guardar, pide ingresar", async () => {
    mockApi({
      "GET /api/admin/schedule": loaded,
      "PUT /api/admin/schedule": () => json(401, { error: "unauthorized" }),
    });
    render(<AdminSchedule />);
    await changeAndSave();
    expect(await screen.findByRole("link", { name: "Ingresar" })).toBeTruthy();
  });

  it("si falla al guardar, lo dice y deja los cambios", async () => {
    mockApi({
      "GET /api/admin/schedule": loaded,
      "PUT /api/admin/schedule": () => json(500, { error: "x" }),
    });
    render(<AdminSchedule />);
    await changeAndSave();
    expect((await screen.findByRole("alert")).textContent).toBe(
      "Algo salió mal. Inténtalo de nuevo en un momento.",
    );
    expect(rule(/reservar hasta/)?.textContent).toContain("2 meses");
    expect(screen.getByRole("button", { name: "Guardar" })).toBeTruthy();
  });
});
