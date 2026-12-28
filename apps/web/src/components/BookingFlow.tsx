import {
  formatDay,
  formatWhen,
  selectionSummary,
  serviceUnavailableMessage,
  slotTakenMessage,
  summarize,
  type BookingResult,
  type PublicService,
  type PublicUser,
} from "@caro/shared";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, formErrorMessage } from "../lib/api";
import { loadBirdArt } from "../lib/bird-art";
import { BirdNote } from "./BirdNote";
import { BookingConfirmation } from "./BookingConfirmation";
import { DayPicker } from "./DayPicker";
import { ServicePicker } from "./ServicePicker";
import { TimePicker } from "./TimePicker";

const UNCONFIRMED_MESSAGE =
  "No pudimos confirmar si tu cita quedó guardada. Revisa Mis citas antes de volver a intentarlo.";

// Sin sesión se ingresa primero y después se vuelve aquí.
const LOGIN_URL = `/ingreso?next=${encodeURIComponent("/reservar")}`;

type Load =
  | { state: "loading" }
  | { state: "error"; message: string }
  | { state: "ready"; user: PublicUser; services: PublicService[]; days: string[] };

type Times =
  | { state: "idle" }
  | { state: "loading" }
  | { state: "error"; message: string }
  | { state: "ready"; times: string[] };

const loadError = (error: string) =>
  error === "network"
    ? "No pudimos cargar la agenda. Revisa tu internet e inténtalo de nuevo."
    : "No pudimos cargar la agenda. Inténtalo de nuevo en un momento.";

const STEPS = ["services", "day", "time"] as const;
type Step = (typeof STEPS)[number];

const STEP_TITLES: Record<Step, string> = {
  services: "Elige los servicios",
  day: "Elige el día",
  time: "Elige la hora",
};

const mainButton =
  "h-12 rounded-xl bg-primary hover:bg-primary-hover px-6 text-base font-medium text-on-primary disabled:opacity-60";

// Reservar (RF05, RF06), de a un paso: servicios → día → hora y confirmar.
export function BookingFlow() {
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [date, setDate] = useState<string>();
  const [time, setTime] = useState<string>();
  const [times, setTimes] = useState<Times>({ state: "idle" });
  // Cambiarlo vuelve a pedir las horas (por ejemplo, después de perder una hora).
  const [timesRequest, setTimesRequest] = useState(0);
  // Aviso para la clienta, junto a la parte que tiene que volver a elegir.
  const [notice, setNotice] = useState<{
    text: string;
    at: "services" | "times";
    // Con un corte de internet la cita puede haber quedado guardada: se enlaza a Mis citas.
    checkMine?: boolean;
  }>();
  const [submitting, setSubmitting] = useState(false);
  const [booked, setBooked] = useState<BookingResult>();
  const [step, setStep] = useState<Step>("services");
  // Ya cambió de paso alguna vez.
  const [moved, setMoved] = useState(false);

  useEffect(() => {
    // Al recargar en un paso avanzado se empieza de nuevo: lo elegido no se guarda.
    window.history.replaceState({ bookingStep: "services" }, "");
    const onBack = (event: PopStateEvent) => {
      const state = event.state as { bookingStep?: Step } | null;
      setMoved(true);
      setStep(state?.bookingStep ?? "services");
    };
    window.addEventListener("popstate", onBack);
    return () => window.removeEventListener("popstate", onBack);
  }, []);

  const fetchAll = useCallback(async () => {
    setLoad({ state: "loading" });
    const me = await api.me();
    if (!me.ok && me.status === 401) {
      window.location.replace(LOGIN_URL);
      return;
    }
    if (!me.ok) return setLoad({ state: "error", message: loadError(me.error) });

    const [services, days] = await Promise.all([api.services(), api.bookingDays()]);
    if (!services.ok) return setLoad({ state: "error", message: loadError(services.error) });
    if (!days.ok) return setLoad({ state: "error", message: loadError(days.error) });
    setLoad({
      state: "ready",
      user: me.data.user,
      services: services.data.services,
      days: days.data.days,
    });
  }, []);

  useEffect(() => {
    void fetchAll();
  }, [fetchAll]);

  // En el orden del catálogo, que es el que la clienta ve.
  const chosen =
    load.state === "ready" ? load.services.filter((service) => selected.has(service.id)) : [];
  // Como texto, para que el efecto de las horas dependa de un valor estable y no de un
  // arreglo nuevo en cada render.
  const chosenIds = chosen.map((service) => service.id).join(",");

  useEffect(() => {
    if (!date || chosenIds === "") {
      setTimes({ state: "idle" });
      return;
    }
    // Si la clienta cambia de día o de servicios antes de que llegue la respuesta, se descarta.
    let current = true;
    setTimes({ state: "loading" });
    void api.bookingTimes(date, chosenIds.split(",")).then((result) => {
      if (!current) return;
      if (!result.ok && result.error === "service_unavailable") {
        setTimes({ state: "idle" });
        return serviceGone(result.fields?.services);
      }
      setTimes(
        result.ok
          ? { state: "ready", times: result.data.times }
          : { state: "error", message: formErrorMessage(result) },
      );
    });
    return () => {
      current = false;
    };
  }, [date, chosenIds, timesRequest]);

  // Caro desactivó un servicio mientras tanto (al pedir las horas o al confirmar): se
  // recarga el catálogo y la clienta vuelve a elegir, en vez de reintentar lo mismo.
  function serviceGone(text: string | undefined) {
    setNotice({ text: text ?? serviceUnavailableMessage, at: "services" });
    setStep("services");
    setSelected(new Set());
    setTime(undefined);
    void fetchAll();
  }

  function toggle(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
    setTime(undefined);
    setNotice(undefined);
  }

  // Elegir el día ya pasa a las horas.
  function chooseDate(value: string) {
    if (value !== date) setTime(undefined);
    setDate(value);
    setNotice(undefined);
    // Para que el colibrí ya esté cuando confirme; si no baja, no importa.
    void loadBirdArt().catch(() => undefined);
    goTo("time");
  }

  // Cada paso es una entrada del historial: el botón de volver del celular va al paso anterior, no
  // afuera de la página.
  function goTo(next: Step) {
    window.history.pushState({ bookingStep: next }, "");
    setMoved(true);
    setStep(next);
  }

  async function confirm() {
    if (!date || !time) return;
    setSubmitting(true);
    const result = await api.book({ serviceIds: chosenIds.split(","), date, time });
    setSubmitting(false);

    if (result.ok) {
      window.scrollTo(0, 0);
      return setBooked(result.data);
    }
    if (result.status === 401) return window.location.replace(LOGIN_URL);

    setTime(undefined);
    if (result.error === "slot_taken") {
      setNotice({ text: result.fields?.time ?? slotTakenMessage, at: "times" });
      setTimesRequest((count) => count + 1);
    } else if (result.error === "service_unavailable") {
      serviceGone(result.fields?.services);
    } else {
      setNotice(
        result.error === "network"
          ? { text: UNCONFIRMED_MESSAGE, at: "times", checkMine: true }
          : { text: formErrorMessage(result), at: "times" },
      );
    }
  }

  if (load.state === "loading") {
    return <BirdNote waiting>Cargando la agenda…</BirdNote>;
  }

  if (load.state === "error") {
    return (
      <div className="flex flex-col items-start gap-3">
        <p role="alert" className="text-danger">
          {load.message}
        </p>
        <button
          type="button"
          onClick={() => void fetchAll()}
          className="h-12 rounded-xl border border-line px-6 text-base font-medium text-ink"
        >
          Reintentar
        </button>
      </div>
    );
  }

  if (booked) {
    return (
      <BookingConfirmation
        result={booked}
        clientName={load.user.name}
        offerPush={load.user.role === "client"}
      />
    );
  }

  // Nunca un paso sin lo que necesita del anterior (por ejemplo, al volver después de recargar).
  const current = chosen.length === 0 ? "services" : step === "time" && !date ? "day" : step;
  const number = STEPS.indexOf(current) + 1;

  return (
    <div className="flex min-h-[calc(100dvh-13rem)] flex-col gap-6">
      <div className="flex flex-col gap-3">
        <div className="flex min-h-11 items-center justify-between">
          <p className="text-sm text-muted">{`Paso ${number} de ${STEPS.length}`}</p>
          {current !== "services" && (
            <button
              type="button"
              onClick={() => window.history.back()}
              className="min-h-11 text-sm text-muted underline"
            >
              Atrás
            </button>
          )}
        </div>
        <div aria-hidden="true" className="flex gap-2">
          {STEPS.map((name, index) => (
            <span
              key={name}
              className={`h-1.5 flex-1 rounded-full transition-colors duration-300 ${index < number ? "bg-accent" : "bg-line-soft"}`}
            />
          ))}
        </div>
        <StepTitle key={current} focused={moved}>
          {STEP_TITLES[current]}
        </StepTitle>
      </div>

      {current === "services" && (
        <div className="flex flex-col gap-3">
          {notice?.at === "services" && (
            <p role="alert" className="text-danger">
              {notice.text}
            </p>
          )}
          <ServicePicker services={load.services} selected={selected} onToggle={toggle} />
        </div>
      )}

      {current === "day" &&
        (load.days.length === 0 ? (
          <p className="text-muted">No hay días disponibles por ahora.</p>
        ) : (
          <DayPicker days={load.days} selected={date} onSelect={chooseDate} />
        ))}

      {current === "time" && date && (
        <div className="flex flex-col gap-4">
          <p className="-mt-3 text-muted">{formatDay(date)}</p>
          {notice?.at === "times" && (
            <p role="alert" className="text-danger">
              {notice.text}
              {notice.checkMine && (
                <>
                  {" "}
                  <a href="/mis-citas" className="font-medium underline">
                    Ir a Mis citas
                  </a>
                </>
              )}
            </p>
          )}
          {times.state === "loading" && <p className="text-muted">Buscando horas…</p>}
          {times.state === "error" && (
            <div className="flex flex-col items-start gap-3">
              <p role="alert" className="text-danger">
                {times.message}
              </p>
              <button
                type="button"
                onClick={() => setTimesRequest((count) => count + 1)}
                className="h-12 rounded-xl border border-line px-6 text-base font-medium text-ink"
              >
                Reintentar
              </button>
            </div>
          )}
          {times.state === "ready" &&
            (times.times.length === 0 ? (
              <p className="text-muted">No quedan horas libres este día. Prueba con otro.</p>
            ) : (
              <TimePicker
                times={times.times}
                selected={time}
                onSelect={(value) => {
                  setTime(value);
                  setNotice(undefined);
                }}
              />
            ))}
        </div>
      )}

      {/* El resumen queda a la vista mientras se elige, con el botón para seguir. */}
      <div className="sticky bottom-0 -mx-4 mt-auto flex flex-col gap-2 border-t border-line-soft bg-canvas px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div role="status" className="text-center">
          {current === "time" && date && time && (
            <p className="font-medium">{formatWhen(date, time)}</p>
          )}
          <p className="text-sm text-muted">
            {chosen.length === 0
              ? "Elige uno o varios servicios."
              : selectionSummary(summarize(chosen))}
          </p>
        </div>
        {current === "time" ? (
          <button
            type="button"
            onClick={() => void confirm()}
            disabled={!time || submitting}
            className={mainButton}
          >
            {submitting ? "Confirmando…" : "Confirmar reserva"}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => goTo(current === "services" ? "day" : "time")}
            disabled={current === "services" ? chosen.length === 0 : !date}
            className={mainButton}
          >
            Continuar
          </button>
        )}
      </div>
    </div>
  );
}

// El título del paso. Al cambiar de paso recibe el foco: el lector de pantalla lo lee y el teclado
// sigue desde ahí. En la primera carga, no.
function StepTitle({ focused, children }: { focused: boolean; children: string }) {
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!focused) return;
    title.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [focused]);
  return (
    <h2 ref={title} tabIndex={-1} className="text-2xl outline-none">
      {children}
    </h2>
  );
}
