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
import { loginUrl } from "../lib/next";
import { BirdScreen } from "./BirdScreen";
import { BookingConfirmation } from "./BookingConfirmation";
import { DayPicker } from "./DayPicker";
import { Icon } from "./Icon";
import { Loading } from "./Loading";
import { LoadProblem } from "./LoadProblem";
import { ServicePicker } from "./ServicePicker";
import { TimePicker } from "./TimePicker";

const UNCONFIRMED_MESSAGE =
  "No pudimos confirmar si tu cita quedó guardada. Revisa Mis citas antes de volver a intentarlo.";

// Sin sesión se ingresa primero y después se vuelve aquí, con lo que ya se había elegido.
const toLogin = () => loginUrl(`/reservar${window.location.search}`);

// Los servicios que ya vienen elegidos desde el catálogo: ?servicios=id1,id2.
const fromCatalog = () =>
  new URLSearchParams(window.location.search).get("servicios")?.split(",") ?? [];

type Load =
  | { state: "loading" }
  | { state: "error"; error: string }
  | { state: "ready"; user: PublicUser; services: PublicService[]; days: string[] };

type Times =
  | { state: "idle" }
  | { state: "loading" }
  | { state: "error"; message: string }
  | { state: "ready"; times: string[] };

const STEPS = ["services", "day", "time"] as const;
type Step = (typeof STEPS)[number];

const STEP_TITLES: Record<Step, string> = {
  services: "¿Qué te quieres hacer?",
  day: "¿Qué día vienes?",
  time: "¿A qué hora?",
};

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
      window.location.replace(toLogin());
      return;
    }
    if (!me.ok) return setLoad({ state: "error", error: me.error });
    // Caro no se agenda a sí misma: las citas las carga desde su agenda.
    if (me.data.user.role === "admin") return window.location.replace("/admin/agenda");

    const [services, days] = await Promise.all([api.services(), api.bookingDays()]);
    if (!services.ok) return setLoad({ state: "error", error: services.error });
    if (!days.ok) return setLoad({ state: "error", error: days.error });
    setLoad({
      state: "ready",
      user: me.data.user,
      services: services.data.services,
      days: days.data.days,
    });
    return services.data.services;
  }, []);

  useEffect(() => {
    void fetchAll().then((services) => {
      // Lo que se eligió en el catálogo ya está elegido: se sigue por el día.
      const chosen = fromCatalog().filter((id) => services?.some((service) => service.id === id));
      if (chosen.length === 0) return;
      setSelected(new Set(chosen));
      goTo("day");
    });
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
    if (result.status === 401) return window.location.replace(toLogin());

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

  if (load.state === "loading") return <Loading label="Cargando la agenda" />;
  if (load.state === "error") {
    return (
      <LoadProblem what="la agenda" error={load.error} onRetry={() => void fetchAll()} contact />
    );
  }

  if (booked) {
    return <BookingConfirmation result={booked} clientName={load.user.name} />;
  }

  // Nunca un paso sin lo que necesita del anterior (por ejemplo, al volver después de recargar).
  const current = chosen.length === 0 ? "services" : step === "time" && !date ? "day" : step;
  const number = STEPS.indexOf(current) + 1;

  return (
    <div className="flex min-h-[calc(100dvh-4.5rem)] flex-col">
      <div className="flex min-h-12 items-center justify-between">
        <p className="text-muted">{`Paso ${number} de ${STEPS.length}`}</p>
        {current !== "services" && (
          <button type="button" onClick={() => window.history.back()} className="btn-text pl-2">
            <Icon name="previous" size={18} weight={2.2} />
            Atrás
          </button>
        )}
      </div>
      <div aria-hidden="true" className="mt-0.5 mb-6.5 flex gap-1.5">
        {STEPS.map((name, index) => (
          <span key={name} className="h-0.75 flex-1 overflow-hidden rounded-full bg-line">
            <span
              className={`block h-full origin-left bg-accent transition-transform duration-500 motion-reduce:transition-none ${index < number ? "" : "scale-x-0"}`}
            />
          </span>
        ))}
      </div>
      <StepTitle key={current} focused={moved}>
        {STEP_TITLES[current]}
      </StepTitle>

      <div key={`${current}-body`} className={`pb-8 ${moved ? "step-in" : ""}`}>
        {current === "services" && (
          <div className="mt-5">
            {notice?.at === "services" && (
              <p role="alert" className="mb-4 text-danger">
                {notice.text}
              </p>
            )}
            <ServicePicker services={load.services} selected={selected} onToggle={toggle} />
          </div>
        )}

        {current === "day" &&
          (load.days.length === 0 ? (
            <BirdScreen compact title="No hay días por ahora">
              Escríbele a Caro para que te avise cuando abra la agenda.
            </BirdScreen>
          ) : (
            <div className="mt-5.5">
              <DayPicker days={load.days} selected={date} onSelect={chooseDate} />
            </div>
          ))}

        {current === "time" && date && (
          <>
            <p className="mt-1.5 mb-5 text-muted first-letter:uppercase">{formatDay(date)}</p>
            {notice?.at === "times" && (
              <p role="alert" className="mb-4 text-danger">
                {notice.text}
                {notice.checkMine && (
                  <>
                    {" "}
                    <a href="/mis-citas" className="link">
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
                  className="btn-line"
                >
                  Intentar de nuevo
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
          </>
        )}
      </div>

      {/* El resumen queda a la vista mientras se elige, con el botón para seguir. */}
      <div className="sticky bottom-0 z-10 -mx-5 mt-auto border-t border-line bg-canvas px-5 pt-3.5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <div role="status" className="mb-3 text-center">
          {current === "time" && date && time && (
            <p className="font-medium first-letter:uppercase">{formatWhen(date, time)}</p>
          )}
          <p>
            {chosen.length === 0
              ? "Todavía no eliges ninguno"
              : selectionSummary(summarize(chosen))}
          </p>
        </div>
        {current === "time" ? (
          <button
            type="button"
            onClick={() => void confirm()}
            disabled={!time || submitting}
            className="btn w-full"
          >
            {submitting ? "Confirmando…" : "Confirmar reserva"}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => goTo(current === "services" ? "day" : "time")}
            disabled={current === "services" ? chosen.length === 0 : !date}
            className="btn w-full"
          >
            {current === "services" ? "Elegir el día" : "Ver horas"}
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
    <h1 ref={title} tabIndex={-1} className="text-[2.5rem] outline-none">
      {children}
    </h1>
  );
}
