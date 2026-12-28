import type { ClientNotice, MyAppointments as Appointments } from "@caro/shared";
import { useCallback, useEffect, useState } from "react";
import { api } from "../lib/api";
import { AppointmentActions } from "./AppointmentActions";
import { AppointmentCard } from "./AppointmentCard";
import { BirdNote } from "./BirdNote";
import { ChangeDone, type Change } from "./ChangeDone";
import { MyAccount } from "./MyAccount";
import { NewNotices, OlderNotices } from "./Notices";
import { PushToggle } from "./PushToggle";

// Sin sesión se ingresa primero y después se vuelve aquí.
const LOGIN_URL = `/ingreso?next=${encodeURIComponent("/mis-citas")}`;

type Load =
  | { state: "loading" }
  | { state: "error"; message: string }
  | { state: "ready"; appointments: Appointments; clientName: string };

const loadError = (error: string) =>
  error === "network"
    ? "No pudimos cargar tus citas. Revisa tu internet e inténtalo de nuevo."
    : "No pudimos cargar tus citas. Inténtalo de nuevo en un momento.";

// Mis citas (RF07): las novedades (RF24), las próximas, con cancelar y reprogramar (RF08, RF09), y
// el historial.
export function MyAppointments() {
  const [load, setLoad] = useState<Load>({ state: "loading" });
  // El último cambio hecho, o un aviso de algo que no se pudo hacer.
  const [done, setDone] = useState<Change>();
  const [notice, setNotice] = useState<string>();
  const [news, setNews] = useState<ClientNotice[]>([]);

  // `quiet` recarga sin volver a "Cargando…", para que la lista no parpadee después de un cambio.
  // Las novedades se piden aparte (`withNews`): después de un cambio de la clienta, las que está
  // viendo siguen en su lugar. Si no cargan, las citas se muestran igual.
  const fetchAppointments = useCallback(async (quiet = false, withNews = !quiet) => {
    if (!quiet) setLoad({ state: "loading" });
    const [me, result, latest] = await Promise.all([
      api.me(),
      api.myAppointments(),
      withNews ? api.notices() : undefined,
    ]);
    if ((!me.ok && me.status === 401) || (!result.ok && result.status === 401)) {
      return window.location.replace(LOGIN_URL);
    }
    if (!me.ok) return setLoad({ state: "error", message: loadError(me.error) });
    // Caro no tiene citas propias: lo que necesita de esta página es su cuenta.
    if (me.data.user.role === "admin") return window.location.replace("/mi-cuenta");
    if (!result.ok) return setLoad({ state: "error", message: loadError(result.error) });
    if (latest?.ok) setNews(latest.data.notices);
    setLoad({
      state: "ready",
      appointments: result.data,
      clientName: me.data.user.name,
    });
  }, []);

  useEffect(() => {
    void fetchAppointments();
  }, [fetchAppointments]);

  // Tocó un aviso con esta página ya abierta (ver sw.js): lo que muestra es de antes.
  useEffect(() => {
    const worker = navigator.serviceWorker as ServiceWorkerContainer | undefined;
    const refresh = (event: MessageEvent<{ type?: string } | null>) => {
      if (event.data?.type === "notice-opened") void fetchAppointments(true, true);
    };
    worker?.addEventListener("message", refresh);
    return () => worker?.removeEventListener("message", refresh);
  }, [fetchAppointments]);

  const changed = useCallback(
    (change: Change) => {
      setDone(change);
      setNotice(undefined);
      void fetchAppointments(true);
    },
    [fetchAppointments],
  );

  const problem = useCallback(
    (message: string) => {
      setNotice(message);
      setDone(undefined);
      void fetchAppointments(true);
    },
    [fetchAppointments],
  );

  if (load.state === "loading") {
    return <BirdNote waiting>Cargando tus citas…</BirdNote>;
  }

  if (load.state === "error") {
    return (
      <div className="flex flex-col items-start gap-3">
        <p role="alert" className="text-danger">
          {load.message}
        </p>
        <button
          type="button"
          onClick={() => void fetchAppointments()}
          className="h-12 rounded-xl border border-line px-6 text-base font-medium text-ink"
        >
          Reintentar
        </button>
      </div>
    );
  }

  const { upcoming, history } = load.appointments;

  return (
    <div className="flex flex-col gap-8">
      {done && <ChangeDone change={done} clientName={load.clientName} />}
      {notice && (
        <p role="alert" className="text-danger">
          {notice}
        </p>
      )}
      <NewNotices notices={news} />

      <section aria-labelledby="proximas" className="flex flex-col gap-3">
        <h2 id="proximas" className="text-2xl">
          Próximas
        </h2>
        {upcoming.length === 0 ? (
          <div className="flex flex-col gap-3">
            <BirdNote>No tienes citas próximas.</BirdNote>
            <a
              href="/reservar"
              className="flex h-12 items-center justify-center rounded-xl bg-primary hover:bg-primary-hover px-6 text-base font-medium text-on-primary"
            >
              Reservar cita
            </a>
          </div>
        ) : (
          <ul className="flex flex-col gap-3">
            {upcoming.map((appointment) => (
              <AppointmentCard key={appointment.id} appointment={appointment}>
                <AppointmentActions
                  appointment={appointment}
                  onDone={changed}
                  onProblem={problem}
                />
              </AppointmentCard>
            ))}
          </ul>
        )}
      </section>

      <PushToggle audience="client" />

      <section aria-labelledby="historial" className="flex flex-col gap-3">
        <h2 id="historial" className="text-2xl">
          Historial
        </h2>
        {history.length === 0 ? (
          <p className="text-muted">Todavía no tienes citas pasadas.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {history.map((appointment) => (
              <AppointmentCard key={appointment.id} appointment={appointment} />
            ))}
          </ul>
        )}
      </section>

      <OlderNotices notices={news} />

      <MyAccount canDelete />
    </div>
  );
}
