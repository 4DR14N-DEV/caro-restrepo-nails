import { useEffect, useId, useState } from "react";
import { api } from "../lib/api";
import { browserPush, type PushBrowser } from "../lib/push";
import { Switch } from "./Switch";

type State =
  | { kind: "loading" }
  // `useful`: le sirve a una clienta, porque puede hacer algo. A Caro se le muestran todos.
  | { kind: "message"; text: string; useful?: boolean }
  | { kind: "error"; text: string }
  | { kind: "off"; publicKey: string; error?: string }
  | { kind: "on"; publicKey: string; endpoint: string; error?: string };

const BLOCKED =
  "Los avisos están bloqueados en este navegador. Permítelos en los ajustes del sitio para activarlos.";
const IOS_INSTALL =
  'Para recibir avisos en iPhone (iOS 16.4 o más nuevo), abre esta página en Safari, toca Compartir y luego "Agregar a pantalla de inicio". Después ábrela desde ese ícono y activa los avisos.';

const COPY = {
  admin: {
    title: "Avisos de citas",
    offer: "Recibe un aviso cuando una clienta reserva, cancela o reprograma.",
  },
  client: {
    title: "Avisos de tus citas",
    offer:
      "Te avisamos si Caro agenda, mueve o cancela una cita tuya, y el día antes te la recordamos.",
  },
};

interface Props {
  // Para quién es: Caro (RF18) o una clienta (RF24). Cambian los textos, y a una clienta no se le
  // muestra lo que no puede resolver: tiene la lista de novedades.
  audience?: keyof typeof COPY;
  // Solo para ofrecerlos: aparece si se pueden activar acá (o al instalar la app en un iPhone), y
  // sigue a la vista después de tocarlo.
  offer?: boolean;
  browser?: PushBrowser;
}

// Activa o desactiva los avisos push en este dispositivo. Cada dispositivo se activa por separado.
export function PushToggle({ audience = "admin", offer = false, browser = browserPush }: Props) {
  const [state, setState] = useState<State>({ kind: "loading" });
  const [busy, setBusy] = useState(false);
  const [touched, setTouched] = useState(false);
  const detailId = useId();

  useEffect(() => {
    let active = true;
    const show = (next: State) => {
      if (active) setState(next);
    };

    async function load() {
      const support = browser.support();
      if (support === "ios-install")
        return show({ kind: "message", text: IOS_INSTALL, useful: true });
      if (support === "unsupported") {
        return show({ kind: "message", text: "Este navegador no puede recibir avisos." });
      }

      const key = await api.pushKey();
      if (!key.ok) {
        return show({ kind: "error", text: "No pudimos revisar los avisos. Recarga la página." });
      }
      const { publicKey } = key.data;
      if (!publicKey) {
        return show({ kind: "message", text: "Los avisos todavía no están configurados." });
      }
      if (browser.permission() === "denied") {
        return show({ kind: "message", text: BLOCKED, useful: true });
      }

      const found = await browser.subscription(publicKey).catch(() => null);
      if (!found) return show({ kind: "off", publicKey });
      const { current } = found;
      // Se cambiaron las claves del servidor: la suscripción vieja ya no recibe avisos. Se
      // borra del servidor (el servicio de push no la da por vencida) y del navegador, y Caro
      // los vuelve a activar.
      if (!found.sameKey) {
        await api.deletePushSubscription(current.endpoint);
        await browser.unsubscribe().catch(() => undefined);
        return show({ kind: "off", publicKey });
      }
      // Se guarda otra vez por si el servidor la había borrado (vencida o de otra cuenta). Si
      // no se pudo, el servidor no tiene a dónde enviar: no se muestra como activa.
      const saved = await api.savePushSubscription(current);
      // Es el dispositivo de Caro y entró una clienta: sus avisos no se tocan, salvo que lo pida.
      if (!saved.ok && saved.error === "device_taken") return show({ kind: "off", publicKey });
      show(
        saved.ok
          ? { kind: "on", publicKey, endpoint: current.endpoint }
          : {
              kind: "off",
              publicKey,
              error: "No pudimos confirmar los avisos en este dispositivo. Actívalos otra vez.",
            },
      );
    }

    void load();
    return () => {
      active = false;
    };
  }, [browser]);

  async function turnOn(publicKey: string) {
    setTouched(true);
    setBusy(true);
    try {
      let subscription;
      try {
        subscription = await browser.subscribe(publicKey);
      } catch {
        setState(
          browser.permission() === "denied"
            ? { kind: "message", text: BLOCKED, useful: true }
            : {
                kind: "off",
                publicKey,
                error: "No pudimos activar los avisos. Inténtalo de nuevo.",
              },
        );
        return;
      }
      const saved = await api.savePushSubscription(subscription);
      setState(
        saved.ok
          ? { kind: "on", publicKey, endpoint: subscription.endpoint }
          : { kind: "off", publicKey, error: "No pudimos activar los avisos. Inténtalo de nuevo." },
      );
    } finally {
      setBusy(false);
    }
  }

  // Primero se borra en el servidor: si falla, el dispositivo sigue suscrito y recibiendo.
  async function turnOff(publicKey: string, endpoint: string) {
    setBusy(true);
    try {
      const deleted = await api.deletePushSubscription(endpoint);
      if (!deleted.ok) {
        setState({
          kind: "on",
          publicKey,
          endpoint,
          error: "No pudimos desactivar los avisos. Inténtalo de nuevo.",
        });
        return;
      }
      await browser.unsubscribe().catch(() => undefined);
      setState({ kind: "off", publicKey });
    } finally {
      setBusy(false);
    }
  }

  const installable = state.kind === "message" && state.text === IOS_INSTALL;
  if (offer && !touched && state.kind !== "off" && !installable) return null;
  if (audience === "client" && state.kind === "message" && !state.useful) return null;

  const { title, offer: pitch } = COPY[audience];
  const on = state.kind === "on";
  const problem =
    state.kind === "error"
      ? state.text
      : state.kind === "off" || state.kind === "on"
        ? state.error
        : undefined;
  const detail =
    state.kind === "message"
      ? state.text
      : on
        ? "Están activos en este dispositivo."
        : state.kind === "loading"
          ? "Cargando…"
          : pitch;
  const alert = problem && (
    <p role="alert" className="mt-2 text-[0.9375rem] text-danger">
      {problem}
    </p>
  );

  // Después de reservar: una invitación, con su botón.
  if (offer) {
    return (
      <section className="rounded-lg border border-line px-5 py-5 text-center">
        <h2 className="text-2xl">{title}</h2>
        <p className="mt-1.5 text-muted">{detail}</p>
        {state.kind === "off" && (
          <button
            type="button"
            disabled={busy}
            onClick={() => turnOn(state.publicKey)}
            className="btn-line mt-4 w-full"
          >
            Activar avisos en este dispositivo
          </button>
        )}
        {alert}
      </section>
    );
  }

  return (
    <section className="border-t border-line py-5">
      <div className="flex items-center gap-4">
        <div className="flex-1">
          <h2 className="font-sans text-lg leading-snug font-normal tracking-normal">{title}</h2>
          <p id={detailId} className="mt-0.5 text-muted">
            {detail}
          </p>
        </div>
        {(state.kind === "off" || state.kind === "on") && (
          <Switch
            label={title}
            checked={on}
            disabled={busy}
            describedBy={detailId}
            onChange={() =>
              void (state.kind === "on"
                ? turnOff(state.publicKey, state.endpoint)
                : turnOn(state.publicKey))
            }
          />
        )}
      </div>
      {alert}
    </section>
  );
}
