// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AdminAgenda } from "../src/components/AdminAgenda";
import {
  agenda,
  ana,
  bodyOf,
  clock,
  item,
  json,
  luisa,
  mockApi,
  queries,
  TODAY,
  type FetchMock,
  type Handler,
} from "./agenda-api";

const row = (client: typeof ana, lastVisit: string | null = null) => ({
  ...client,
  registeredOn: "2026-10-05",
  upcoming: 0,
  next: null,
  lastVisit,
});
const catalog = [
  { id: "s1", name: "Semipermanente manos", priceCop: 40000, durationMinutes: 60 },
  { id: "s3", name: "Retiro", priceCop: 15000, durationMinutes: 30 },
];

// Horas libres de un día que cierra a las 7:00 p. m.
const freeTimes = (values: Record<string, unknown> = {}) => ({
  times: ["09:00", "09:15", "10:00", "10:40", "15:00", "16:30"],
  late: [{ time: "18:00", until: "19:30" }],
  closesAt: "19:00",
  ...values,
});
const TIMES = "GET /api/admin/appointments/times";
const timesQueries = (fetchMock: FetchMock) => queries(fetchMock, "/api/admin/appointments/times");

const routes = {
  "GET /api/admin/clients/list": () =>
    json(200, { clients: [row(ana, "2026-11-02"), row(luisa, "2026-11-20")] }),
  "GET /api/services": () => json(200, { services: catalog }),
  [TIMES]: () => json(200, freeTimes()),
};

const sheet = (name = "Nueva cita") => within(screen.getByRole("dialog", { name }));
const part = (name: RegExp, title?: string) =>
  userEvent.click(sheet(title).getByRole("button", { name }));
const pick = async (name: RegExp) =>
  userEvent.click(await sheet().findByRole("checkbox", { name }));
const hoursIn = async (name: string, title?: string) =>
  within(await sheet(title).findByRole("group", { name }))
    .getAllByRole("button")
    .map((button) => button.textContent);

// Abre «Nueva cita» desde el hueco de hoy, con Ana ya elegida.
async function newAppointment(extra: Record<string, Handler | Handler[]> = {}) {
  const fetchMock = mockApi({ ...routes, ...extra });
  render(<AdminAgenda clock={clock} />);
  await userEvent.click(await screen.findByRole("button", { name: /Agendar aquí/ }));
  await userEvent.click(await sheet().findByRole("button", { name: /Ana María/ }));
  return fetchMock;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  window.history.replaceState(null, "", "/");
});

describe("Nueva cita", () => {
  it("clienta, servicios, día y hora en una hoja; al guardar ofrece avisarle", async () => {
    const fetchMock = await newAppointment({
      "POST /api/admin/appointments": () =>
        json(201, { appointment: item({ date: "2026-11-24", time: "10:00", canMark: false }) }),
    });
    // Al elegir la clienta ya pasa a los servicios.
    await pick(/Semipermanente manos/);
    await pick(/Retiro/);
    expect(sheet().getByRole("status").textContent).toBe("1 h 30 min, $55.000");
    await userEvent.click(sheet().getByRole("button", { name: /^Día y hora/ }));
    expect(sheet().getByLabelText<HTMLInputElement>("Otra fecha").value).toBe(TODAY);
    await userEvent.click(sheet().getByRole("button", { name: "martes 24 de noviembre" }));
    await waitFor(() =>
      expect(timesQueries(fetchMock).at(-1)).toEqual({ date: "2026-11-24", services: "s1,s3" }),
    );
    await userEvent.click(await sheet().findByRole("button", { name: "10:00 a. m." }));
    expect(sheet().getByRole("button", { name: /^Día y hora/ }).textContent).toContain(
      "mar 24 nov, 10:00 a. m.",
    );
    await userEvent.click(sheet().getByRole("button", { name: "Agendar" }));

    expect(bodyOf(fetchMock, "POST")).toEqual({
      clientId: "c1",
      serviceIds: ["s1", "s3"],
      date: "2026-11-24",
      time: "10:00",
    });
    expect(await screen.findByText("Cita guardada.")).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Avisar a Ana María por WhatsApp" }).getAttribute("href"),
    ).toBe(
      "https://wa.me/573001234567?text=" +
        encodeURIComponent(
          "Hola Ana María, soy Caro. Te agendé Retiro y Semipermanente manos el martes 24 de noviembre a las 10:00 a. m. ¡Te espero!",
        ),
    );
    expect(screen.queryByRole("dialog")).toBeNull();
    // Se muestra el día donde quedó.
    expect(screen.getByRole("heading", { name: "Martes 24 de noviembre" })).toBeTruthy();
  });

  it("primero ofrece a las últimas que vinieron, y busca sin tildes o por celular", async () => {
    mockApi(routes);
    render(<AdminAgenda clock={clock} />);
    await userEvent.click(await screen.findByRole("button", { name: /Agendar aquí/ }));
    const names = () =>
      sheet()
        .queryAllByRole("listitem")
        .map((option) => option.textContent);
    await sheet().findByText("Las últimas que vinieron");
    expect(names()).toEqual([
      expect.stringContaining("LuisaVino el vie 20 nov"),
      expect.stringContaining("Ana MaríaVino el lun 2 nov"),
    ]);

    const search = sheet().getByLabelText("Nombre o celular");
    await userEvent.type(search, "maria");
    expect(names()).toEqual([expect.stringContaining("Ana María300 123 4567")]);
    await userEvent.clear(search);
    await userEvent.type(search, "300 987");
    expect(names()).toEqual([expect.stringContaining("Luisa")]);
    await userEvent.clear(search);
    await userEvent.type(search, "zoe");
    expect(names()).toEqual([]);
    expect(sheet().getByText(/Ninguna coincide/)).toBeTruthy();
  });

  it("«Seguir» lleva a lo que falta, y si ya está ahí dice qué es", async () => {
    mockApi(routes);
    render(<AdminAgenda clock={clock} />);
    await userEvent.click(await screen.findByRole("button", { name: /Agendar aquí/ }));
    const next = () => userEvent.click(sheet().getByRole("button", { name: "Seguir" }));
    await next();
    expect(sheet().getByRole("alert").textContent).toBe("Elige una clienta.");
    await userEvent.click(await sheet().findByRole("button", { name: /Luisa/ }));
    expect(sheet().queryByRole("alert")).toBeNull();
    await next();
    expect(sheet().getByRole("alert").textContent).toBe("Elige al menos un servicio.");
  });

  it("desde un hueco ya trae la hora, o la primera que se ofrece en él", async () => {
    // Son las 10:00: el hueco empieza ahora. La API ofrece las 10:40, después de otra cita.
    await newAppointment({ [TIMES]: () => json(200, freeTimes({ times: ["10:40", "15:00"] })) });
    await pick(/Retiro/);
    await waitFor(() =>
      expect(sheet().getByRole("button", { name: /^Día y hora/ }).textContent).toContain(
        "Hoy, 10:40 a. m.",
      ),
    );
    expect(sheet().getByRole("button", { name: "Agendar" })).toBeTruthy();
  });

  it("se abre desde el menú, desde otra página (?nueva=1) y desde una ficha (?clienta=)", async () => {
    mockApi(routes);
    const link = document.createElement("a");
    link.dataset.newAppointment = "";
    link.href = "/admin/agenda?nueva=1";
    document.body.append(link);
    render(<AdminAgenda clock={clock} />);
    await screen.findByRole("region", { name: "Agenda del día" });
    await userEvent.click(link);
    expect(sheet()).toBeTruthy();
    link.remove();
    cleanup();

    window.history.replaceState(null, "", "/admin/agenda?nueva=1");
    render(<AdminAgenda clock={clock} />);
    expect(await screen.findByRole("dialog", { name: "Nueva cita" })).toBeTruthy();
    // Se usa una vez: al recargar la página no se abre sola de nuevo.
    expect(window.location.search).toBe("");
    cleanup();

    window.history.replaceState(null, "", "/admin/agenda?clienta=c2");
    render(<AdminAgenda clock={clock} />);
    await screen.findByRole("dialog", { name: "Nueva cita" });
    expect(sheet().getByRole("button", { name: /^Clienta/ }).textContent).toContain("Luisa");
    expect(await sheet().findByRole("checkbox", { name: /Retiro/ })).toBeTruthy();
  });

  it("si la hora choca con otra cita, lo dice y vuelve a pedir las horas libres", async () => {
    const fetchMock = await newAppointment({
      "POST /api/admin/appointments": () =>
        json(409, { error: "slot_taken", fields: { time: "Esa hora choca con otra cita." } }),
      [TIMES]: [
        () => json(200, freeTimes()),
        () => json(200, freeTimes({ times: ["09:00", "15:00"] })),
      ],
    });
    await pick(/Retiro/);
    await part(/^Día y hora/);
    await userEvent.click(await sheet().findByRole("button", { name: "10:00 a. m." }));
    await userEvent.click(sheet().getByRole("button", { name: "Agendar" }));

    expect((await sheet().findByRole("alert")).textContent).toBe("Esa hora choca con otra cita.");
    await waitFor(() => expect(sheet().queryByRole("button", { name: "10:00 a. m." })).toBeNull());
    expect(timesQueries(fetchMock)).toHaveLength(2);
  });

  it("sin servicios no hay horas; después las separa en mañana y tarde, y «Más horas» suma los cuartos", async () => {
    const fetchMock = await newAppointment();
    await part(/^Día y hora/);
    expect(sheet().getByText("Elige los servicios para ver las horas libres.")).toBeTruthy();
    expect(timesQueries(fetchMock)).toEqual([]);

    await part(/^Servicios/);
    await pick(/Retiro/);
    await part(/^Día y hora/);
    // La de las 10:40 es la hora justo después de otra cita: se ve siempre.
    expect(await hoursIn("Horas de la mañana")).toEqual([
      "9:00 a. m.",
      "10:00 a. m.",
      "10:40 a. m.",
    ]);
    expect(await hoursIn("Horas de la tarde")).toEqual(["3:00 p. m.", "4:30 p. m."]);
    await userEvent.click(sheet().getByRole("button", { name: "Más horas" }));
    expect(await hoursIn("Horas de la mañana")).toContain("9:15 a. m.");
  });

  it("la primera hora libre después de otra cita se ve siempre, aunque caiga en un cuarto", async () => {
    await newAppointment({
      [TIMES]: () =>
        json(200, freeTimes({ times: ["09:00", "09:15", "10:45", "11:00", "11:15"], late: [] })),
    });
    await pick(/Retiro/);
    await part(/^Día y hora/);
    expect(await hoursIn("Horas de la mañana")).toEqual([
      "9:00 a. m.",
      "10:45 a. m.",
      "11:00 a. m.",
    ]);
  });

  it("si termina después del cierre lo avisa, y extiende el día y agenda con un solo toque", async () => {
    const fetchMock = await newAppointment({
      "POST /api/admin/appointments": () =>
        json(201, { appointment: item({ time: "18:00", canMark: false }) }),
    });
    await pick(/Semipermanente manos/);
    await part(/^Día y hora/);
    expect(await hoursIn("Horas que terminan después del cierre")).toEqual(["6:00 p. m."]);
    await userEvent.click(sheet().getByRole("button", { name: "6:00 p. m." }));
    expect(
      sheet().getByText(
        "Este servicio termina a las 7:30 p. m. y ese día cierras a las 7:00 p. m.",
      ),
    ).toBeTruthy();
    expect(sheet().queryByRole("button", { name: "Agendar" })).toBeNull();
    await userEvent.click(
      sheet().getByRole("button", { name: "Extender hasta las 7:30 p. m. y agendar" }),
    );
    expect(bodyOf(fetchMock, "POST")).toEqual({
      clientId: "c1",
      serviceIds: ["s1"],
      date: TODAY,
      time: "18:00",
      extendUntil: "19:30",
    });
  });

  it("un día que no atiende o sin horas lo dice; sin hora elegida no guarda", async () => {
    const fetchMock = await newAppointment({
      [TIMES]: [
        () => json(200, { times: [], late: [], closesAt: null }),
        () => json(200, freeTimes({ times: [], late: [] })),
      ],
    });
    await pick(/Retiro/);
    await part(/^Día y hora/);
    expect(await sheet().findByText("Ese día no atiendes. Elige otro.")).toBeTruthy();
    await userEvent.click(sheet().getByRole("button", { name: "Seguir" }));
    expect(sheet().getByRole("alert").textContent).toBe("Elige la hora.");

    fireEvent.change(sheet().getByLabelText("Otra fecha"), { target: { value: "2026-11-24" } });
    expect(
      await sheet().findByText("No quedan horas libres ese día. Prueba con otro."),
    ).toBeTruthy();
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === "POST")).toBe(false);
  });

  it("al cambiar los servicios, la hora elegida se suelta si ya no entra", async () => {
    await newAppointment({
      [TIMES]: [
        () => json(200, freeTimes()),
        () => json(200, freeTimes({ times: ["09:00", "10:00"] })),
        () => json(200, freeTimes({ times: ["09:00"] })),
      ],
    });
    const when = () => sheet().getByRole("button", { name: /^Día y hora/ }).textContent;
    await pick(/Retiro/);
    await waitFor(() => expect(when()).toContain("10:00 a. m."));
    await pick(/Semipermanente manos/);
    await waitFor(() => expect(sheet().getByRole("button", { name: "Agendar" })).toBeTruthy());
    expect(when()).toContain("10:00 a. m.");
    await pick(/Retiro/);
    await waitFor(() => expect(when()).toContain("Sin elegir"));
    expect(sheet().getByRole("button", { name: "Seguir" })).toBeTruthy();
  });

  it("un día que ya pasó no tiene huecos para agendar", async () => {
    window.history.replaceState(null, "", "/admin/agenda?dia=2026-11-20");
    mockApi({ ...routes, "GET /api/admin/agenda": agenda([item({ date: "2026-11-20" })]) });
    render(<AdminAgenda clock={clock} />);
    await screen.findByRole("region", { name: "Agenda del día" });
    expect(screen.queryByRole("button", { name: /Agendar aquí/ })).toBeNull();
  });
});

describe("Editar una cita", () => {
  const later = { time: "15:00", canMark: false };

  async function edit(
    extra: Record<string, Handler | Handler[]> = {},
    values: Record<string, unknown> = later,
  ) {
    const fetchMock = mockApi({
      ...routes,
      "GET /api/admin/agenda": agenda([item(values)]),
      ...extra,
    });
    render(<AdminAgenda clock={clock} />);
    const day = within(await screen.findByRole("region", { name: "Agenda del día" }));
    await userEvent.click(day.getByRole("button", { name: /Ana María/ }));
    await userEvent.click(screen.getByRole("button", { name: "Editar" }));
    return fetchMock;
  }
  const form = () => sheet("Editar cita");
  const save = () => userEvent.click(form().getByRole("button", { name: "Guardar" }));

  it("trae la cita cargada; mover la hora avisa con el mensaje de cambio", async () => {
    const fetchMock = await edit({
      "PATCH /api/admin/appointments/a1": () =>
        json(200, { appointment: item({ time: "16:30", canMark: false }) }),
    });
    expect(form().getByRole("button", { name: /^Clienta/ }).textContent).toContain("Ana María");
    expect(form().getByRole("button", { name: /^Servicios/ }).textContent).toContain("2 servicios");
    const current = await form().findByRole("button", { name: "3:00 p. m." });
    expect(current.getAttribute("aria-pressed")).toBe("true");
    expect(timesQueries(fetchMock)[0]).toMatchObject({ date: TODAY, appointment: "a1" });
    await userEvent.click(form().getByRole("button", { name: "4:30 p. m." }));
    await save();

    expect(bodyOf(fetchMock, "PATCH")).toEqual({
      clientId: "c1",
      serviceIds: ["s1", "s3"],
      date: TODAY,
      time: "16:30",
    });
    expect(
      (await screen.findByRole("link", { name: "Avisar a Ana María por WhatsApp" })).getAttribute(
        "href",
      ),
    ).toBe(
      "https://wa.me/573001234567?text=" +
        encodeURIComponent(
          "Hola Ana María, soy Caro. Moví tu cita de Retiro y Semipermanente manos al lunes 23 de noviembre a las 4:30 p. m. ¡Te espero!",
        ),
    );
  });

  it("una cita vieja fuera de horario muestra su hora aparte y se puede guardar sin moverla", async () => {
    const old = { time: "20:15", canMark: false };
    const fetchMock = await edit(
      { "PATCH /api/admin/appointments/a1": () => json(200, { appointment: item(old) }) },
      old,
    );
    expect(await hoursIn("Hora actual", "Editar cita")).toEqual(["8:15 p. m."]);
    await save();
    expect(bodyOf(fetchMock, "PATCH").time).toBe("20:15");
  });

  it("reasignar a otra clienta le avisa a la nueva con el mensaje de cita agendada", async () => {
    const fetchMock = await edit({
      "PATCH /api/admin/appointments/a1": () =>
        json(200, { appointment: item({ ...later, client: luisa }) }),
    });
    await part(/^Clienta/, "Editar cita");
    await userEvent.click(await form().findByRole("button", { name: /Luisa/ }));
    await save();

    expect(bodyOf(fetchMock, "PATCH").clientId).toBe("c2");
    expect(
      (await screen.findByRole("link", { name: "Avisar a Luisa por WhatsApp" })).getAttribute(
        "href",
      ),
    ).toContain(encodeURIComponent("Hola Luisa, soy Caro. Te agendé"));
  });

  it("«Cerrar» la deja como estaba", async () => {
    const fetchMock = await edit();
    await userEvent.click(form().getByRole("button", { name: "Cerrar" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === "PATCH")).toBe(false);
  });
});
