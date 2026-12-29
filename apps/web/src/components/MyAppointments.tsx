import type {
  AppointmentState,
  ClientNotice,
  MyAppointment,
  MyAppointments as Appointments,
} from "@caro/shared";
import { useCallback, useEffect, useState } from "react";
import { api } from "../lib/api";
import { AddToCalendar } from "./AddToCalendar";
import { AppointmentRow } from "./AppointmentRow";
import { AskCaro } from "./AskCaro";
import { BirdScreen } from "./BirdScreen";
import { CancelSheet } from "./CancelSheet";
import { ChangeDone, type Change } from "./ChangeDone";
import { Icon } from "./Icon";
import { Loading } from "./Loading";
import { LoadProblem } from "./LoadProblem";
import { NextAppointment } from "./NextAppointment";
import { Notices } from "./Notices";
import { RescheduleFlow } from "./RescheduleFlow";
import { Sheet } from "./Sheet";

// Sin sesión se ingresa primero y después se vuelve aquí.
const LOGIN_URL = `/ingreso?next=${encodeURIComponent("/mis-citas")}`;

type Load =
  | { state: "loading" }
  | { state: "error"; error: string }
  | { state: "ready"; appointments: Appointments; clientName: string };

const STATE_LABELS: Record<AppointmentState, string> = {
  upcoming: "Confirmada",
  past: "Pasada",
  completed: "Completada",
  no_show: "No asistió",
  cancelled: "Cancelada",
};

// Lo que se está haciendo con una cita, en una hoja.
interface Doing {
  appointment: MyAppointment;
  what: "change" | "reschedule" | "cancel";
}

// Mis citas (RF07): la próxima en grande, las que siguen, las novedades (RF24) y el historial.
// Cancelar y reprogramar (RF08, RF09) se abren en una hoja.
export function MyAppointments() {
  const [load, setLoad] = useState<Load>({ state: "loading" });
  // El último cambio hecho, o un aviso de algo que no se pudo hacer.
  const [done, setDone] = useState<Change>();
  const [notice, setNotice] = useState<string>();
  const [news, setNews] = useState<ClientNotice[]>([]);
  const [doing, setDoing] = useState<Doing>();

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
    if (!me.ok) return setLoad({ state: "error", error: me.error });
    // Caro no tiene citas propias: lo que necesita de esta página es su cuenta.
    if (me.data.user.role === "admin") return window.location.replace("/admin/cuenta");
    if (!result.ok) return setLoad({ state: "error", error: result.error });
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
      setDoing(undefined);
      window.scrollTo(0, 0);
      setNotice(undefined);
      void fetchAppointments(true);
    },
    [fetchAppointments],
  );

  const problem = useCallback(
    (message: string) => {
      setNotice(message);
      setDoing(undefined);
      setDone(undefined);
      void fetchAppointments(true);
    },
    [fetchAppointments],
  );

  if (load.state === "loading") return <Loading label="Cargando tus citas" card rows={3} />;
  if (load.state === "error") {
    return (
      <LoadProblem
        what="tus citas"
        comfort="Siguen guardadas."
        error={load.error}
        onRetry={() => void fetchAppointments()}
        contact
      />
    );
  }

  const { upcoming, history } = load.appointments;
  const [next, ...later] = upcoming;
  const close = () => setDoing(undefined);

  return (
    <div className="grid items-start gap-9 lg:grid-cols-[26rem_minmax(0,1fr)] lg:gap-16">
      <div className="flex flex-col gap-5">
        {done && <ChangeDone change={done} clientName={load.clientName} />}
        {notice && (
          <p role="alert" className="text-danger">
            {notice}
          </p>
        )}
        {next ? (
          <NextAppointment
            appointment={next}
            onReschedule={() => setDoing({ appointment: next, what: "reschedule" })}
            onCancel={() => setDoing({ appointment: next, what: "cancel" })}
          />
        ) : (
          <BirdScreen
            compact={Boolean(done)}
            title={history.length > 0 ? "No tienes citas próximas" : "Todavía no tienes citas"}
            actions={
              <>
                <a href="/reservar" className="btn w-full">
                  Reservar cita
                </a>
                <a href="/servicios" className="btn-text mt-2">
                  Ver servicios y precios
                </a>
              </>
            }
          >
            Elige qué te quieres hacer y mira los días que hay.
          </BirdScreen>
        )}
      </div>

      <div className="flex flex-col gap-8">
        {later.length > 0 && (
          <section aria-labelledby="despues">
            <h2 id="despues" className="mb-3.5 text-[2rem]">
              Después
            </h2>
            <ul className="border-b border-line">
              {later.map((appointment) => (
                <AppointmentRow
                  key={appointment.id}
                  appointment={appointment}
                  detailed
                  aside={
                    <button
                      type="button"
                      onClick={() => setDoing({ appointment, what: "change" })}
                      className="btn-text"
                    >
                      Cambiar
                    </button>
                  }
                />
              ))}
            </ul>
          </section>
        )}

        <Notices notices={news} />

        {history.length > 0 && (
          <details>
            <summary className="btn-text cursor-pointer pl-2.5">
              <Icon name="next" size={17} weight={2.2} />
              Ver citas anteriores
            </summary>
            <ul aria-label="Citas anteriores" className="mt-2 border-b border-line">
              {history.map((appointment) => (
                <AppointmentRow
                  key={appointment.id}
                  appointment={appointment}
                  aside={
                    <span className="text-[0.9375rem] text-muted">
                      {STATE_LABELS[appointment.state]}
                    </span>
                  }
                />
              ))}
            </ul>
          </details>
        )}

        {next && (
          <a href="/reservar" className="btn-line min-h-13.5">
            Reservar otra cita
          </a>
        )}
      </div>

      {doing?.what === "change" && (
        <ChangeSheet
          appointment={doing.appointment}
          onChoose={(what) => setDoing({ ...doing, what })}
          onClose={close}
        />
      )}
      {doing?.what === "reschedule" && (
        <RescheduleFlow
          appointment={doing.appointment}
          onDone={changed}
          onProblem={problem}
          onBack={close}
        />
      )}
      {doing?.what === "cancel" && (
        <CancelSheet
          appointment={doing.appointment}
          onDone={changed}
          onProblem={problem}
          onBack={close}
        />
      )}
    </div>
  );
}

// Lo que se puede hacer con una cita que no es la próxima.
function ChangeSheet({
  appointment,
  onChoose,
  onClose,
}: {
  appointment: MyAppointment;
  onChoose: (what: "reschedule" | "cancel") => void;
  onClose: () => void;
}) {
  const { canReschedule, canCancel } = appointment;
  return (
    <Sheet title="Tu cita" onClose={onClose}>
      <ul className="mb-5 border-b border-line">
        <AppointmentRow appointment={appointment} detailed aside={null} />
      </ul>
      <div className="flex flex-col gap-2.5">
        {canReschedule && (
          <button type="button" onClick={() => onChoose("reschedule")} className="btn">
            Reprogramar
          </button>
        )}
        {canCancel && (
          <button type="button" onClick={() => onChoose("cancel")} className="btn-line">
            Cancelar
          </button>
        )}
        {!(canReschedule && canCancel) && (
          <p className="text-center text-muted">
            Para cambios, <AskCaro />.
          </p>
        )}
        <AddToCalendar appointment={appointment} />
      </div>
    </Sheet>
  );
}
