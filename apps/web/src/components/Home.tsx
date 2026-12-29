import { bogotaDate, type PublicUser } from "@caro/shared";
import { useEffect, useRef, useState } from "react";
import { api, logoutErrorMessage } from "../lib/api";
import { firstName, greeting, nextAppointmentLine, todayLine } from "../lib/home";
import { browserPush, keepSubscribed, type PushBrowser } from "../lib/push";
import { rememberSession, signOut } from "../lib/session";
import { keepTimes } from "../lib/text";
import { Icon, type IconName } from "./Icon";

// Después de borrar la cuenta (RF22), Mi cuenta trae a la clienta aquí con ?cuenta=borrada.
function accountDeleted(): boolean {
  return new URLSearchParams(window.location.search).get("cuenta") === "borrada";
}

// Lo que Caro maneja, además de la agenda.
const PANEL: { href: string; label: string; icon: IconName }[] = [
  { href: "/admin/clientas", label: "Clientas", icon: "clients" },
  { href: "/admin/servicios", label: "Servicios", icon: "services" },
  { href: "/admin/horario", label: "Horario", icon: "schedule" },
];

const actions = "flex flex-col lg:w-80";

function Welcome({ title, children }: { title: string; children: string | undefined }) {
  return (
    <div className="my-auto py-8 text-center lg:my-0 lg:py-0 lg:pb-8 lg:text-left">
      <h1 className="text-[clamp(2.25rem,11.8vw,2.875rem)] text-balance lg:text-6xl">{title}</h1>
      <p className="mx-auto mt-3.5 min-h-[3.2rem] max-w-72 text-[1.0625rem] text-balance text-muted lg:mx-0 lg:max-w-sm lg:text-lg">
        {children && keepTimes(children)}
      </p>
    </div>
  );
}

// Sin cuenta. Es también lo que lleva el HTML, así que se ve sin esperar a la API.
function Visitor({ deleted = false }: { deleted?: boolean }) {
  return (
    <>
      <div className="my-auto py-8 text-center lg:my-0 lg:py-0 lg:pb-8 lg:text-left">
        {deleted && (
          <p
            role="status"
            className="mb-6 rounded-md bg-success-soft px-4 py-3 text-center text-success"
          >
            Tu cuenta fue borrada.
          </p>
        )}
        <h1 className="text-[clamp(2.75rem,13.8vw,3.375rem)] lg:text-7xl">Un rato para ti</h1>
        <p className="mx-auto mt-3.5 max-w-68 text-[1.0625rem] text-balance text-muted lg:mx-0 lg:max-w-85 lg:text-lg">
          Semipermanente, acrílico y press on, con cita.
        </p>
      </div>
      <div className={actions}>
        <a href="/reservar" className="btn shine">
          Reservar cita
        </a>
        <a
          href="/servicios"
          className="btn-text mt-2 min-h-12 self-center lg:absolute lg:top-5 lg:right-88 lg:mt-0 lg:no-underline"
        >
          Ver servicios y precios
        </a>
        <div className="mt-4 grid grid-cols-2 gap-3 border-t border-edge pt-4.5 lg:absolute lg:top-5 lg:right-20 lg:mt-0 lg:flex lg:border-0 lg:pt-0">
          <a href="/ingreso" className="btn-line lg:min-h-12 lg:border-0">
            Ingresar
          </a>
          <a href="/registro" className="btn-line lg:min-h-12">
            Crear cuenta
          </a>
        </div>
      </div>
    </>
  );
}

const row = "list-row min-h-14.5 border-edge text-[1.0625rem]";

function Client({ user, unread }: { user: PublicUser; unread: number }) {
  // Mientras llega, el lugar queda reservado para que la página no salte. Si no carga, no se dice
  // nada de la cita: está en Mis citas.
  const [line, setLine] = useState<string>();
  useEffect(() => {
    void api
      .myAppointments()
      .then((result) =>
        setLine(
          result.ok ? nextAppointmentLine(result.data.upcoming[0]) : "Qué bueno verte por aquí.",
        ),
      );
  }, []);

  return (
    <>
      <Welcome title={`Hola, ${firstName(user.name)}`}>{line}</Welcome>
      <div className={actions}>
        <a href="/reservar" className="btn shine">
          Reservar cita
        </a>
        <nav aria-label="Tu cuenta" className="mt-4 border-b border-edge">
          <a
            href="/mis-citas"
            aria-label={
              unread > 0
                ? `Mis citas, ${unread} ${unread === 1 ? "novedad" : "novedades"}`
                : undefined
            }
            className={row}
          >
            <span className="flex-1">Mis citas</span>
            {unread > 0 && (
              <span className="rounded-full bg-primary px-2.5 py-0.5 text-sm text-on-primary">
                {unread} {unread === 1 ? "novedad" : "novedades"}
              </span>
            )}
            <Icon name="next" size={18} />
          </a>
          <a href="/servicios" className={row}>
            <span className="flex-1">Servicios y precios</span>
            <Icon name="next" size={18} />
          </a>
          <a href="/mi-cuenta" className={row}>
            <span className="flex-1">Mi cuenta</span>
            <Icon name="next" size={18} />
          </a>
        </nav>
      </div>
    </>
  );
}

// La portada de Caro: su día y su panel. No ofrece reservar: ella agenda desde la agenda.
function Caro({ user }: { user: PublicUser }) {
  const [now] = useState(() => new Date());
  const [line, setLine] = useState<string>();
  useEffect(() => {
    const today = bogotaDate(now);
    void api
      .agenda(today, today, false)
      .then((result) =>
        setLine(result.ok ? todayLine(result.data.appointments, now) : "Tu agenda te espera."),
      );
  }, [now]);

  return (
    <>
      <Welcome title={`${greeting(now)}, ${firstName(user.name)}`}>{line}</Welcome>
      <div className={actions}>
        <a href="/admin/agenda" className="btn shine">
          Ver mi agenda
        </a>
        <nav aria-label="Panel" className="mt-3.5 grid grid-cols-3 gap-2.5">
          {PANEL.map(({ href, label, icon }) => (
            <a
              key={href}
              href={href}
              className="btn-line min-h-21 flex-col gap-1.5 px-1 text-[0.9375rem]"
            >
              <Icon name={icon} size={22} />
              {label}
            </a>
          ))}
        </nav>
      </div>
    </>
  );
}

// La portada según quién entra: sin cuenta, una clienta o Caro.
export function Home({ browser = browserPush }: { browser?: PushBrowser }) {
  const [user, setUser] = useState<PublicUser | null | undefined>(undefined);
  const [unread, setUnread] = useState(0);
  // De quién son los avisos de este dispositivo, cuando entra una clienta.
  const device = useRef<ReturnType<typeof keepSubscribed>>(undefined);
  const [logoutError, setLogoutError] = useState<string>();

  useEffect(() => {
    void api.me().then((result) => {
      setUser(result.ok ? result.data.user : null);
      rememberSession(result.ok);
      if (!result.ok) return;
      setUnread(result.data.unreadNotices);
      if (result.data.user.role === "client") device.current = keepSubscribed(browser);
    });
  }, [browser]);

  // Solo se muestra como "afuera" si el servidor confirmó que cerró la sesión.
  async function logout(role: PublicUser["role"]) {
    if (await signOut(role, browser, device.current)) {
      setLogoutError(undefined);
      setUser(null);
    } else {
      setLogoutError(logoutErrorMessage);
    }
  }

  const column = "flex flex-1 flex-col lg:block lg:flex-none";
  if (!user) {
    return (
      <div className={`${column} ${user === undefined ? "session-unknown" : ""}`}>
        <Visitor deleted={user === null && accountDeleted()} />
      </div>
    );
  }

  return (
    <div className={column}>
      {user.role === "admin" ? <Caro user={user} /> : <Client user={user} unread={unread} />}
      <div className="mt-2 flex justify-center gap-7 text-muted lg:w-80">
        {user.role === "admin" && (
          <a href="/mi-cuenta" className="btn-text">
            Mi cuenta
          </a>
        )}
        <button type="button" onClick={() => void logout(user.role)} className="btn-text">
          Salir
        </button>
      </div>
      {logoutError && (
        <p role="alert" className="text-center text-danger lg:w-80">
          {logoutError}
        </p>
      )}
    </div>
  );
}
