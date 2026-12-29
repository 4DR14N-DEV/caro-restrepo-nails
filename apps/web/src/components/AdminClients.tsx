import { addDays, bogotaDate, formatDayShort, formatTime, type ClientRow } from "@caro/shared";
import { useCallback, useEffect, useState } from "react";
import { api } from "../lib/api";
import { findClients } from "../lib/client-search";
import { keepTimes } from "../lib/text";
import { useMediaQuery } from "../lib/use-media-query";
import { BirdScreen } from "./BirdScreen";
import { ClientFile } from "./ClientFile";
import { Icon } from "./Icon";
import { Initial } from "./Initial";
import { Loading } from "./Loading";
import { LoadProblem } from "./LoadProblem";
import { PanelGate } from "./PanelGate";

type Load =
  | { state: "loading" }
  | { state: "signed-out" }
  | { state: "forbidden" }
  | { state: "error"; error: string }
  | { state: "ready"; clients: ClientRow[] };

// "Próxima: hoy, 2:00 p. m.", "Próxima: mar 5 ene, 1:00 p. m.".
function nextText({ next }: ClientRow, today: string): string {
  if (!next) return "Sin citas próximas";
  const day =
    next.date === today
      ? "hoy"
      : next.date === addDays(today, 1)
        ? "mañana"
        : formatDayShort(next.date);
  return keepTimes(`Próxima: ${day}, ${formatTime(next.time)}`);
}

const FILTERS = [
  { label: "Todas", withAppointment: false },
  { label: "Con cita", withAppointment: true },
];

// Panel de Caro: las clientas con cuenta, con su próxima cita, y la ficha de cada una (RF17). En el
// celular la ficha toma toda la pantalla; en el computador va al lado de la lista.
export function AdminClients() {
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [query, setQuery] = useState("");
  const [onlyNext, setOnlyNext] = useState(false);
  const [selected, setSelected] = useState<string>();
  const [problem, setProblem] = useState<string>();
  const wide = useMediaQuery("(min-width: 64rem)");

  // `quiet` recarga sin volver a mostrar la espera (por ejemplo, después de un aviso).
  const fetchClients = useCallback(async (quiet = false) => {
    if (!quiet) setLoad({ state: "loading" });
    const result = await api.adminClients();
    if (result.ok) return setLoad({ state: "ready", clients: result.data.clients });
    if (result.status === 401) return setLoad({ state: "signed-out" });
    if (result.status === 403) return setLoad({ state: "forbidden" });
    setLoad({ state: "error", error: result.error });
  }, []);

  useEffect(() => {
    void fetchClients();
  }, [fetchClients]);

  // La ficha es una entrada del historial: el botón de volver del celular regresa a la lista.
  useEffect(() => {
    const onBack = (event: PopStateEvent) =>
      setSelected((event.state as { client?: string } | null)?.client);
    window.addEventListener("popstate", onBack);
    return () => window.removeEventListener("popstate", onBack);
  }, []);

  function open(client: ClientRow) {
    setProblem(undefined);
    if (wide) return setSelected(client.id);
    window.history.pushState({ client: client.id }, "");
    setSelected(client.id);
    window.scrollTo(0, 0);
  }

  const lostAccess = useCallback(
    (status: number) => setLoad({ state: status === 401 ? "signed-out" : "forbidden" }),
    [],
  );
  // Ya no tiene cuenta: se recarga la lista para que no quede a la vista.
  const gone = useCallback(() => {
    setSelected(undefined);
    setProblem("Esa clienta ya no está disponible.");
    void fetchClients(true);
  }, [fetchClients]);

  const page = "mx-auto max-w-md px-5 pt-5.5";
  if (load.state !== "ready") {
    return (
      <div className={page}>
        <h1 className="mb-4.5 text-[2.75rem]">Clientas</h1>
        {load.state === "loading" && <Loading label="Cargando tus clientas" rows={7} />}
        {load.state === "signed-out" && <PanelGate next="/admin/clientas" />}
        {load.state === "forbidden" && <PanelGate />}
        {load.state === "error" && (
          <LoadProblem what="tus clientas" error={load.error} onRetry={() => void fetchClients()} />
        )}
      </div>
    );
  }

  const { clients } = load;
  const today = bogotaDate(new Date());
  const shown = findClients(clients, query).filter(({ next }) => !onlyNext || next);
  // En el computador siempre hay una ficha abierta: la elegida o la primera.
  const current = clients.find(({ id }) => id === selected) ?? (wide ? shown[0] : undefined);
  const file = current && (
    <ClientFile
      key={current.id}
      client={current}
      alone={!wide}
      onLostAccess={lostAccess}
      onGone={gone}
    />
  );

  if (file && !wide) {
    return (
      <div className={`${page} step-in pt-2.5`}>
        <button
          type="button"
          onClick={() => window.history.back()}
          className="mb-3.5 -ml-1.5 flex min-h-12 items-center gap-1.5"
        >
          <Icon name="previous" />
          Clientas
        </button>
        {file}
      </div>
    );
  }

  return (
    <div className="lg:grid lg:grid-cols-[26.25rem_minmax(0,1fr)]">
      <section
        aria-label="Lista"
        className={`${page} lg:sticky lg:top-0 lg:mx-0 lg:h-dvh lg:max-w-none lg:overflow-y-auto lg:border-r lg:border-line lg:pt-6.5 lg:pb-6`}
      >
        <div className="mb-4.5 flex items-baseline justify-between">
          <h1 className="text-[2.75rem]">Clientas</h1>
          <span className="text-muted">{clients.length} en total</span>
        </div>
        {problem && (
          <p role="alert" className="mb-4 rounded-md bg-danger-soft px-4 py-3 text-danger">
            {problem}
          </p>
        )}
        {clients.length === 0 ? (
          <BirdScreen compact title="Todavía no hay clientas">
            Aparecen acá cuando crean su cuenta.
          </BirdScreen>
        ) : (
          <>
            <label className="flex flex-col gap-1.5">
              Buscar por nombre o celular
              <span className="relative">
                <span className="absolute top-4 left-4 text-muted">
                  <Icon name="search" />
                </span>
                <input
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  className="field pl-12"
                />
              </span>
            </label>
            <div role="group" aria-label="Filtrar" className="mt-3 mb-1.5 flex gap-5.5">
              {FILTERS.map(({ label, withAppointment }) => (
                <button
                  key={label}
                  type="button"
                  aria-pressed={onlyNext === withAppointment}
                  onClick={() => setOnlyNext(withAppointment)}
                  className="min-h-11.5 border-b-2 border-transparent text-muted aria-pressed:border-primary aria-pressed:text-ink"
                >
                  {label}
                </button>
              ))}
            </div>
            {shown.length === 0 ? (
              <p className="border-t border-line py-5 text-muted">
                {query.trim()
                  ? "No hay clientas con ese nombre o celular."
                  : "Ninguna tiene una cita próxima."}
              </p>
            ) : (
              <ul className="border-b border-line">
                {shown.map((client) => (
                  <li key={client.id}>
                    <button
                      type="button"
                      aria-current={wide && client.id === current?.id ? "true" : undefined}
                      onClick={() => open(client)}
                      className="list-row min-h-19 hover:bg-surface-alt aria-[current]:bg-surface-alt lg:px-3.5"
                    >
                      <Initial name={client.name} />
                      <span className="flex-1 leading-snug">
                        <span className="text-lg">{client.name}</span>
                        <br />
                        <span className="text-muted">{nextText(client, today)}</span>
                      </span>
                      <Icon name="next" size={18} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </section>
      {file && <section className="max-w-150 px-12 pt-9.5">{file}</section>}
    </div>
  );
}
