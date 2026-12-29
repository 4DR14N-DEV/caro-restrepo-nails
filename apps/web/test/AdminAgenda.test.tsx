// @vitest-environment happy-dom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AdminAgenda } from "../src/components/AdminAgenda";
import {
  agenda,
  agendaQueries,
  bodyOf,
  clock,
  exception,
  item,
  json,
  mockApi,
  screenIs,
  TODAY,
  type Handler,
} from "./agenda-api";

const WEEK = { from: "2026-11-23", to: "2026-11-29" };

const timeline = async () => within(await screen.findByRole("region", { name: "Agenda del día" }));
const show = () => render(<AdminAgenda clock={clock} />);

// Toca una cita en el día y devuelve su hoja.
async function openAppointment(name = /Ana María/) {
  await userEvent.click((await timeline()).getByRole("button", { name }));
  return within(screen.getByRole("dialog"));
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  window.history.replaceState(null, "", "/");
});

describe("AdminAgenda: acceso", () => {
  it("sin sesión pide ingresar con la cuenta de Caro y vuelve a la agenda", async () => {
    mockApi({ "GET /api/admin/agenda": () => json(401, { error: "unauthorized" }) });
    show();
    expect((await screen.findByRole("link", { name: "Ingresar" })).getAttribute("href")).toBe(
      "/ingreso?next=%2Fadmin%2Fagenda",
    );
  });

  it("a una clienta le dice que la página es solo para Caro", async () => {
    mockApi({ "GET /api/admin/agenda": () => json(403, { error: "forbidden" }) });
    show();
    expect(await screen.findByText("Esta página es solo para Caro.")).toBeTruthy();
  });

  it("si no carga, lo dice y permite reintentar", async () => {
    mockApi({ "GET /api/admin/agenda": [() => json(500, { error: "internal_error" }), agenda()] });
    show();
    expect((await screen.findByRole("alert")).textContent).toContain("No pudimos cargar la agenda");
    await userEvent.click(screen.getByRole("button", { name: "Intentar de nuevo" }));
    expect(await timeline()).toBeTruthy();
  });
});

describe("AdminAgenda: abrir desde un aviso (RF18)", () => {
  it("con ?dia= abre la agenda en ese día", async () => {
    window.history.replaceState(null, "", "/admin/agenda?dia=2026-11-30");
    const fetchMock = mockApi();
    show();
    expect(await screen.findByRole("heading", { name: "Lunes 30 de noviembre" })).toBeTruthy();
    expect(agendaQueries(fetchMock)[0]).toEqual({ from: "2026-11-30", to: "2026-12-06" });
  });

  it("una fecha inválida en ?dia= se ignora y muestra hoy", async () => {
    window.history.replaceState(null, "", "/admin/agenda?dia=2026-02-30");
    const fetchMock = mockApi();
    show();
    expect(await screen.findByRole("heading", { name: "Hoy, lunes 23" })).toBeTruthy();
    expect(agendaQueries(fetchMock)[0]).toEqual(WEEK);
  });
});

describe("AdminAgenda: día", () => {
  it("muestra hoy por defecto, con cada cita, su estado, los huecos y lo que suma", async () => {
    const fetchMock = mockApi({
      "GET /api/admin/agenda": agenda([
        item({ time: "08:00", durationMinutes: 60, status: "completed", canCancel: false }),
        item({ id: "a2", time: "15:00", client: { id: "c2", name: "Luisa", phone: null } }),
      ]),
    });
    show();

    const day = await timeline();
    expect(agendaQueries(fetchMock)[0]).toEqual(WEEK);
    const rows = day.getAllByRole("listitem").map((row) => row.textContent);
    expect(rows).toEqual([
      expect.stringContaining("Ana MaríaRetiro y Semipermanente manos"),
      expect.stringContaining("5 h libres"),
      expect.stringContaining("LuisaRetiro y Semipermanente manos, $55.000"),
      expect.stringContaining("2 h 20 min libres"),
    ]);
    expect(day.getByText("Completada")).toBeTruthy();
    expect(screen.getByText("1 cita hecha y 1 por hacer.")).toBeTruthy();
    expect(screen.getByText("El día suma $110.000")).toBeTruthy();
  });

  it("arriba está la próxima clienta de hoy, con cuánto falta, WhatsApp y la llamada", async () => {
    mockApi({
      "GET /api/admin/agenda": agenda([
        item({ time: "08:00", durationMinutes: 60 }),
        item({
          id: "a2",
          time: "11:50",
          client: { id: "c2", name: "Luisa Paz", phone: "+573009876543" },
        }),
      ]),
    });
    show();
    const next = within(await screen.findByRole("region", { name: "Próxima cita" }));
    expect(next.getByText("En 1 h 50 min")).toBeTruthy();
    expect(next.getByRole("button", { name: "Luisa" })).toBeTruthy();
    expect(next.getByRole("link", { name: "Llamar a Luisa Paz" }).getAttribute("href")).toBe(
      "tel:+573009876543",
    );
    expect(next.getByRole("link", { name: "WhatsApp" }).getAttribute("href")).toContain(
      encodeURIComponent("Hola Luisa Paz, te recuerdo tu cita"),
    );
  });

  it("una cita que ya pasó sin marcar se nota", async () => {
    mockApi({ "GET /api/admin/agenda": agenda([item({ time: "08:00", durationMinutes: 60 })]) });
    show();
    expect((await timeline()).getByText("Por marcar")).toBeTruthy();
    expect(screen.queryByRole("region", { name: "Próxima cita" })).toBeNull();
  });

  it("una cita en curso se va pintando, y lo dice también con palabras", async () => {
    // Son las 10:00 y va de 9:00 a 11:00.
    mockApi({ "GET /api/admin/agenda": agenda([item({ time: "09:00", durationMinutes: 120 })]) });
    show();
    const visit = (await timeline()).getByRole("button", { name: /Ana María.*Ahora/ });
    expect(visit.querySelector<HTMLElement>(".polish-coat")?.style.height).toBe("50%");
  });

  it("cuando por hoy no queda ninguna, la tarjeta muestra la de otro día", async () => {
    const later = item({
      id: "a5",
      date: "2026-11-24",
      client: { id: "c2", name: "Luisa", phone: null },
    });
    mockApi({
      "GET /api/admin/agenda": agenda([
        item({ time: "08:00", status: "completed", canCancel: false }),
        later,
      ]),
    });
    show();
    const next = within(await screen.findByRole("region", { name: "Próxima cita" }));
    expect(next.getByText("Mañana")).toBeTruthy();
    expect(next.getByRole("button", { name: "Luisa" })).toBeTruthy();
  });

  it("se cambia de día en la tira sin volver a pedir la misma semana, y con las flechas a otra", async () => {
    const fetchMock = mockApi();
    show();
    await timeline();
    await userEvent.click(screen.getByRole("button", { name: "martes 24 de noviembre" }));
    expect(await screen.findByRole("heading", { name: "Martes 24 de noviembre" })).toBeTruthy();
    expect(agendaQueries(fetchMock)).toHaveLength(1);

    await userEvent.click(screen.getByRole("button", { name: "Semana siguiente" }));
    expect(await screen.findByRole("heading", { name: "Martes 1 de diciembre" })).toBeTruthy();
    expect(agendaQueries(fetchMock).at(-1)).toEqual({ from: "2026-11-30", to: "2026-12-06" });

    await userEvent.click(screen.getByRole("button", { name: "Hoy" }));
    expect(await screen.findByRole("heading", { name: "Hoy, lunes 23" })).toBeTruthy();
  });

  it("un festivo dice que no se atiende", async () => {
    window.history.replaceState(null, "", "/admin/agenda?dia=2026-12-08");
    mockApi();
    show();
    expect(await screen.findByRole("heading", { name: "Festivo" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "martes 8 de diciembre, no atiendes" })).toBeTruthy();
    expect(screen.queryByText(/libres/)).toBeNull();
  });

  it("«Ver canceladas» las pide a la API y las muestra aparte, sin ocupar el día", async () => {
    const cancelled = item({ id: "a9", status: "cancelled", canMark: false, canCancel: false });
    const fetchMock = mockApi({ "GET /api/admin/agenda": [agenda(), agenda([cancelled])] });
    show();
    await timeline();
    await userEvent.click(screen.getByRole("button", { name: "Ver canceladas" }));
    await waitFor(() =>
      expect(agendaQueries(fetchMock).at(-1)).toEqual({ ...WEEK, cancelled: "1" }),
    );
    const list = within(await screen.findByRole("list", { name: "Canceladas" }));
    expect(list.getByRole("button").textContent).toContain("Ana María");
    expect((await timeline()).queryByText(/Ana María/)).toBeNull();
  });
});

describe("AdminAgenda: una cita", () => {
  it("muestra todo de la cita, y el recordatorio por WhatsApp ya escrito", async () => {
    mockApi({ "GET /api/admin/agenda": agenda([item()]) });
    show();
    await openAppointment();
    const sheet = screen.getByRole("dialog", { name: "Ana María" });
    expect(sheet.textContent).toContain("lunes 23 de noviembre, 9:00 a 10:30 a. m.");
    expect(sheet.textContent).toContain("1 h 30 min, $55.000");
    expect(sheet.textContent).toContain("300 123 4567");
    expect(sheet.textContent).toContain("Ahora");
    expect(within(sheet).getByRole("link", { name: "Llamar" }).getAttribute("href")).toBe(
      "tel:+573001234567",
    );
    expect(
      within(sheet).getByRole("link", { name: "Recordar por WhatsApp" }).getAttribute("href"),
    ).toBe(
      "https://wa.me/573001234567?text=" +
        encodeURIComponent(
          "Hola Ana María, te recuerdo tu cita de Retiro y Semipermanente manos el lunes 23 de noviembre a las 9:00 a. m. ¡Te espero!",
        ),
    );
  });

  it("no ofrece recordar una completada, ni llamar a una cuenta borrada", async () => {
    mockApi({
      "GET /api/admin/agenda": agenda([
        item({ status: "completed", canCancel: false }),
        item({
          id: "a3",
          time: "15:00",
          client: { id: "c9", name: "Clienta eliminada", phone: null },
        }),
      ]),
    });
    show();
    const done = await openAppointment();
    expect(done.queryByRole("link", { name: "Recordar por WhatsApp" })).toBeNull();
    expect(done.queryByRole("button", { name: "Editar" })).toBeNull();
    await userEvent.click(done.getByRole("button", { name: "Cerrar" }));
    expect((await openAppointment(/Clienta eliminada/)).queryByRole("link")).toBeNull();
  });

  it("marca completada y muestra el estado nuevo", async () => {
    const fetchMock = mockApi({
      "GET /api/admin/agenda": agenda([item()]),
      "PATCH /api/admin/appointments/a1/status": () =>
        json(200, { appointment: item({ status: "completed", canCancel: false }) }),
    });
    show();
    const sheet = await openAppointment();
    await userEvent.click(sheet.getByRole("button", { name: "Completada" }));

    expect(bodyOf(fetchMock, "PATCH")).toEqual({ status: "completed" });
    await waitFor(() =>
      expect(sheet.getByRole("button", { name: "Completada" }).getAttribute("aria-pressed")).toBe(
        "true",
      ),
    );
    expect(sheet.queryByRole("button", { name: "Cancelar" })).toBeNull();
    await userEvent.click(sheet.getByRole("button", { name: "Cerrar" }));
    expect((await timeline()).getByText("Completada")).toBeTruthy();
  });

  it("si todavía no empezó, no ofrece marcarla", async () => {
    mockApi({ "GET /api/admin/agenda": agenda([item({ time: "15:00", canMark: false })]) });
    show();
    const sheet = await openAppointment();
    expect(sheet.queryByRole("button", { name: "Completada" })).toBeNull();
    expect(sheet.queryByRole("button", { name: "No asistió" })).toBeNull();
    expect(sheet.getByRole("button", { name: "Cancelar" })).toBeTruthy();
  });

  it("cancelar pide confirmación y después ofrece avisar a la clienta", async () => {
    const fetchMock = mockApi({
      "GET /api/admin/agenda": agenda([item()]),
      "PATCH /api/admin/appointments/a1/status": () =>
        json(200, { appointment: item({ status: "cancelled", canMark: false, canCancel: false }) }),
    });
    show();
    await userEvent.click((await openAppointment()).getByRole("button", { name: "Cancelar" }));
    expect(screen.getByRole("dialog", { name: "¿Cancelar esta cita?" })).toBeTruthy();
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === "PATCH")).toBe(false);
    await userEvent.click(screen.getByRole("button", { name: "Sí, cancelar" }));

    expect(await screen.findByText("Cita cancelada.")).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(
      screen.getByRole("link", { name: "Avisar a Ana María por WhatsApp" }).getAttribute("href"),
    ).toBe(
      "https://wa.me/573001234567?text=" +
        encodeURIComponent(
          "Hola Ana María, soy Caro. Tuve que cancelar tu cita de Retiro y Semipermanente manos del lunes 23 de noviembre a las 9:00 a. m. Escríbeme para buscar otro horario.",
        ),
    );
    expect((await timeline()).queryByText(/Ana María/)).toBeNull();
  });

  it("si la API no deja el cambio, avisa y recarga", async () => {
    const message = "Solo puedes marcarla cuando la cita ya empezó.";
    const fetchMock = mockApi({
      "GET /api/admin/agenda": agenda([item()]),
      "PATCH /api/admin/appointments/a1/status": () =>
        json(409, { error: "status_not_allowed", fields: { form: message } }),
    });
    show();
    await userEvent.click((await openAppointment()).getByRole("button", { name: "No asistió" }));
    expect((await screen.findByRole("alert")).textContent).toBe(message);
    await waitFor(() => expect(agendaQueries(fetchMock)).toHaveLength(2));
  });
});

describe("AdminAgenda: semana y mes", () => {
  const appointments = [
    item(),
    item({
      id: "a2",
      date: "2026-11-25",
      time: "14:00",
      client: { id: "c2", name: "Luisa", phone: null },
    }),
  ];

  it("en el celular, seis columnas y debajo el día que se toca, con sus citas y huecos", async () => {
    screenIs("phone");
    const fetchMock = mockApi({ "GET /api/admin/agenda": agenda(appointments) });
    show();
    await userEvent.click(await screen.findByRole("button", { name: "Semana" }));
    expect(screen.getByRole("heading", { name: "23 a 28 nov" })).toBeTruthy();
    // Las flechas dicen a dónde llevan.
    expect(screen.getByRole("button", { name: "Semana anterior: 16 a 21 nov" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Semana siguiente: 30 nov a 5 dic" })).toBeTruthy();

    const glance = within(await screen.findByRole("region", { name: "La semana de un vistazo" }));
    expect(glance.getAllByRole("button")).toHaveLength(6);
    await userEvent.click(
      glance.getByRole("button", {
        name: "miércoles 25 de noviembre: 1 cita, $55.000. Quedan 8 h 20 min libres",
      }),
    );
    const day = within(screen.getByRole("region", { name: "miércoles 25 de noviembre" }));
    expect(day.getAllByRole("listitem").map((row) => row.textContent)).toEqual([
      "9:005 h libresAgendar",
      "2:00LuisaRetiro y Semipermanente manos, 1 h 30 min",
      "3:403 h 20 min libresAgendar",
    ]);
    // Es la misma semana: no hace falta pedirla otra vez.
    expect(agendaQueries(fetchMock)).toEqual([WEEK]);
  });

  it("en pantallas grandes, una columna por día con los nombres, y al lado los huecos de hoy", async () => {
    screenIs("wide");
    mockApi({ "GET /api/admin/agenda": agenda(appointments, [exception({ reason: "Almuerzo" })]) });
    show();
    await userEvent.click(await screen.findByRole("button", { name: "Semana" }));

    const week = within(await screen.findByRole("region", { name: "La semana" }));
    expect(week.getByRole("button", { name: /^Luisa/ }).textContent).toContain("Semi en manos");
    expect(week.getByText("Descanso 1:00–2:00 p. m., Almuerzo")).toBeTruthy();
    const gaps = within(screen.getByRole("region", { name: "Huecos de hoy" }));
    expect(gaps.getAllByRole("button").map((gap) => gap.textContent)).toEqual([
      "10:40 a. m.2 h 20 min",
      "2:00 p. m.5 h",
    ]);

    await userEvent.click(week.getByRole("button", { name: /^Abrir miércoles 25/ }));
    expect(await screen.findByRole("heading", { name: "Miércoles 25 de noviembre" })).toBeTruthy();
  });

  it("el mes dice qué tan lleno está cada día; al tocar uno, su resumen y cómo abrirlo", async () => {
    const blocked = exception({
      date: "2026-11-26",
      kind: "block",
      from: "00:00",
      to: "24:00",
      allDay: true,
    });
    const fetchMock = mockApi({ "GET /api/admin/agenda": agenda(appointments, [blocked]) });
    show();
    await userEvent.click(await screen.findByRole("button", { name: "Mes" }));
    await waitFor(() =>
      expect(agendaQueries(fetchMock).at(-1)).toEqual({ from: "2026-10-26", to: "2026-12-06" }),
    );
    const month = within(await screen.findByRole("group", { name: "noviembre de 2026" }));
    expect(month.getByRole("button", { name: "jueves 26 de noviembre, bloqueado" })).toBeTruthy();
    await userEvent.click(
      month.getByRole("button", { name: "miércoles 25 de noviembre, ocupado al 15 por ciento" }),
    );
    const chosen = within(screen.getByRole("region", { name: "Día elegido" }));
    expect(chosen.getByText(/1 cita, \$55\.000/)).toBeTruthy();
    await userEvent.click(chosen.getByRole("button", { name: "Abrir el día" }));
    expect(await screen.findByRole("heading", { name: "Miércoles 25 de noviembre" })).toBeTruthy();
  });

  it('tocar "Día" estando en hoy no deja la agenda cargando', async () => {
    mockApi();
    show();
    await timeline();
    await userEvent.click(screen.getByRole("button", { name: "Día" }));
    expect(await timeline()).toBeTruthy();
  });
});

describe("AdminAgenda: horario del día", () => {
  async function openSchedule(routes: Record<string, Handler | Handler[]> = {}) {
    const fetchMock = mockApi(routes);
    show();
    await timeline();
    await userEvent.click(screen.getByRole("button", { name: "Cambiar el horario de este día" }));
    return { fetchMock, sheet: within(screen.getByRole("dialog", { name: "Horario del día" })) };
  }

  it("lista lo cargado con su tipo, franja y motivo, y «Quitar» lo borra", async () => {
    const early = exception({ id: "e2", kind: "extra_open", from: "08:00", to: "09:00" });
    const { fetchMock, sheet } = await openSchedule({
      "GET /api/admin/agenda": [
        agenda([], [exception({ reason: "Almuerzo" }), early]),
        agenda([], [early]),
      ],
      "DELETE /api/admin/exceptions/e1": () => Promise.resolve(new Response(null, { status: 204 })),
    });
    const [pause, open] = sheet.getAllByRole("listitem");
    expect(pause?.textContent).toContain("Descanso 1:00–2:00 p. m., Almuerzo");
    expect(open?.textContent).toContain("Abre más temprano 8:00–9:00 a. m.");

    await userEvent.click(sheet.getAllByRole("button", { name: "Quitar" })[0] as HTMLElement);
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === "DELETE")).toBe(true);
    await waitFor(() => expect(sheet.getAllByRole("listitem")).toHaveLength(1));
  });

  it("«Quitar» se deshabilita mientras borra: un doble toque manda un solo pedido", async () => {
    let finish: (response: Response) => void = () => {};
    const { fetchMock, sheet } = await openSchedule({
      "GET /api/admin/agenda": agenda([], [exception()]),
      "DELETE /api/admin/exceptions/e1": () =>
        new Promise<Response>((resolve) => {
          finish = resolve;
        }),
    });
    const remove = sheet.getByRole<HTMLButtonElement>("button", { name: "Quitar" });
    await userEvent.click(remove);
    await userEvent.click(remove);
    expect(fetchMock.mock.calls.filter(([, init]) => init?.method === "DELETE")).toHaveLength(1);
    expect(remove.disabled).toBe(true);
    finish(new Response(null, { status: 204 }));
  });

  it("agrega un descanso con su franja y motivo, y se ve en el día", async () => {
    const { fetchMock, sheet } = await openSchedule({
      "GET /api/admin/agenda": [agenda(), agenda([], [exception({ reason: "Almuerzo" })])],
      "POST /api/admin/exceptions": () => json(201, { exception: exception() }),
    });
    await userEvent.selectOptions(sheet.getByLabelText("Qué"), "break");
    await userEvent.selectOptions(sheet.getByLabelText("Desde"), "13:00");
    await userEvent.selectOptions(sheet.getByLabelText("Hasta"), "14:00");
    await userEvent.type(sheet.getByLabelText("Motivo (opcional)"), "Almuerzo");
    await userEvent.click(sheet.getByRole("button", { name: "Guardar" }));

    expect(bodyOf(fetchMock, "POST")).toEqual({
      date: TODAY,
      kind: "break",
      from: "13:00",
      to: "14:00",
      reason: "Almuerzo",
    });
    expect(await sheet.findByText(/Descanso 1:00–2:00 p\. m\./)).toBeTruthy();
    await userEvent.click(sheet.getByRole("button", { name: "Cerrar" }));
    expect((await timeline()).getByText("Descanso 1:00–2:00 p. m., Almuerzo")).toBeTruthy();
  });

  it("bloquear todo el día no pide horas; abrir más temprano pide solo desde", async () => {
    const { fetchMock, sheet } = await openSchedule({
      "POST /api/admin/exceptions": () => json(201, { exception: exception() }),
    });
    await userEvent.selectOptions(sheet.getByLabelText("Qué"), "block_day");
    expect(sheet.queryByLabelText("Desde")).toBeNull();
    expect(sheet.queryByLabelText("Hasta")).toBeNull();
    await userEvent.click(sheet.getByRole("button", { name: "Guardar" }));
    expect(bodyOf(fetchMock, "POST")).toEqual({ date: TODAY, kind: "block_day" });

    fetchMock.mockClear();
    await userEvent.selectOptions(sheet.getByLabelText("Qué"), "extra_open");
    expect(sheet.queryByLabelText("Hasta")).toBeNull();
    await userEvent.selectOptions(sheet.getByLabelText("Desde"), "08:00");
    await userEvent.click(sheet.getByRole("button", { name: "Guardar" }));
    expect(bodyOf(fetchMock, "POST")).toEqual({ date: TODAY, kind: "extra_open", from: "08:00" });
  });

  it("cerrar más tarde pide solo hasta, y las horas se leen en a. m. y p. m.", async () => {
    const { fetchMock, sheet } = await openSchedule({
      "POST /api/admin/exceptions": () => json(201, { exception: exception() }),
    });
    await userEvent.selectOptions(sheet.getByLabelText("Qué"), "late_close");
    expect(sheet.queryByLabelText("Desde")).toBeNull();
    const until = sheet.getByLabelText<HTMLSelectElement>("Hasta");
    expect(until.selectedOptions[0]?.textContent).toBe("8:00 p. m.");
    expect(until.options[until.options.length - 1]?.value).toBe("21:00");
    await userEvent.selectOptions(until, "20:30");
    await userEvent.click(sheet.getByRole("button", { name: "Guardar" }));
    expect(bodyOf(fetchMock, "POST")).toEqual({ date: TODAY, kind: "late_close", to: "20:30" });
  });

  it("si choca con citas, muestra el aviso de la API", async () => {
    const message = "Ya hay citas en esa franja. Muévelas o cancélalas primero.";
    const { sheet } = await openSchedule({
      "POST /api/admin/exceptions": () =>
        json(409, { error: "exception_conflict", fields: { form: message } }),
    });
    await userEvent.selectOptions(sheet.getByLabelText("Qué"), "block_day");
    await userEvent.click(sheet.getByRole("button", { name: "Guardar" }));
    expect((await sheet.findByRole("alert")).textContent).toBe(message);
  });

  it("un día que ya pasó no se puede cambiar", async () => {
    window.history.replaceState(null, "", "/admin/agenda?dia=2026-11-20");
    mockApi({
      "GET /api/admin/agenda": agenda(
        [item({ date: "2026-11-20" })],
        [exception({ date: "2026-11-20" })],
      ),
    });
    show();
    // Tocar el descanso en el día también abre el horario.
    await userEvent.click((await timeline()).getByRole("button", { name: /^Descanso/ }));
    const sheet = within(screen.getByRole("dialog", { name: "Horario del día" }));
    expect(sheet.getByText("No se puede cambiar el horario de un día que ya pasó.")).toBeTruthy();
    expect(sheet.queryByRole("button", { name: "Guardar" })).toBeNull();
    expect(sheet.queryByRole("button", { name: "Quitar" })).toBeNull();
  });
});
