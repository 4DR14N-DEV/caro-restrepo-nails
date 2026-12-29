import { bogotaDate, type MyAppointment, type PublicUser } from "@caro/shared";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { api, logoutErrorMessage } from "../lib/api";
import { greeting, nextAppointmentLine, todayLine } from "../lib/home";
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

const actions = "flex w-full flex-col gap-3 lg:w-88";

function Welcome({ title, children }: { title: string; children: ReactNode }) {
  const [hello = "", name] = title.split(", ");
  return (
    <div className="text-center lg:text-left">
      <h1 className="text-[clamp(2.125rem,10.4vw,2.75rem)] text-balance lg:text-6xl">
        {/* "Buenas tardes," no se parte: si no entra, el nombre baja solo. */}
        {hello.length < 15 && name ? (
          <>
            <span className="whitespace-nowrap">{hello},</span> {name}
          </>
        ) : (
          title
        )}
      </h1>
      <div className="mx-auto mt-3.5 min-h-[3.2rem] max-w-80 text-[1.0625rem] text-balance text-muted lg:mx-0 lg:max-w-sm lg:text-lg">
        {children}
      </div>
    </div>
  );
}

// Sin cuenta. Es también lo que lleva el HTML, así que se ve sin esperar a la API.
function Visitor({ deleted = false }: { deleted?: boolean }) {
  return (
    <>
      <div className="text-center lg:text-left">
        {deleted && (
          <p
            role="status"
            className="mb-6 rounded-lg bg-success-soft px-4 py-3 text-center text-success"
          >
            Tu cuenta fue borrada.
          </p>
        )}
        <h1 className="text-[clamp(2.5rem,11.6vw,3.25rem)] text-balance lg:text-[4.5rem] lg:leading-[1.05]">
          Un espacio <span className="whitespace-nowrap">para ti</span>
        </h1>
        <p className="mx-auto mt-4 max-w-76 text-[1.125rem] text-balance text-muted lg:mx-0 lg:max-w-100 lg:text-xl">
          Trae tu idea y vete mirándote las manos todo el día.
        </p>
      </div>
      <div className={actions}>
        <a href="/reservar" className="btn">
          Reservar cita
        </a>
        <div className="grid grid-cols-2 gap-3 lg:absolute lg:top-5 lg:right-20 lg:flex">
          <a href="/servicios" className="btn-line col-span-2 lg:min-h-11.5">
            Ver servicios y precios
          </a>
          <a href="/ingreso" className="btn-line lg:min-h-11.5">
            Ingresar
          </a>
          <a href="/registro" className="btn-line lg:min-h-11.5">
            Crear cuenta
          </a>
        </div>
      </div>
    </>
  );
}

const row = "list-row tap-row min-h-14.5 text-[1.0625rem]";
const go = (
  <span className="go">
    <Icon name="next" size={17} weight={2} />
  </span>
);

function Client({ user, unread, now }: { user: PublicUser; unread: number; now: Date }) {
  // Mientras llega, el lugar queda reservado para que la página no salte. Si no carga, no se dice
  // nada de la cita: está en Mis citas.
  const [next, setNext] = useState<MyAppointment | "none">();
  useEffect(() => {
    void api
      .myAppointments()
      .then((result) => setNext((result.ok && result.data.upcoming[0]) || "none"));
  }, []);

  return (
    <>
      <Welcome title={greeting(now, user.name)}>
        {next === "none" && "¿Qué te quieres hacer esta vez?"}
        {next && next !== "none" && (
          // Solo un adelanto: el contador, los servicios y los cambios están en Mis citas.
          <a href="/mis-citas" className="btn-text mt-0.5 min-h-12 px-5 text-base">
            {nextAppointmentLine(next, now)}
            <Icon name="next" size={17} weight={2} />
          </a>
        )}
      </Welcome>
      <div className={actions}>
        <a href="/reservar" className="btn">
          Reservar cita
        </a>
        <nav aria-label="Tu cuenta" className="border-b border-line">
          <a href="/mis-citas" className={row}>
            <span className="flex-1">
              Mis citas<span className="sr-only">{unread > 0 && ", "}</span>
            </span>
            {unread > 0 && (
              <span className="rounded-full bg-primary px-2.5 py-0.5 text-sm font-medium text-on-primary">
                {unread} {unread === 1 ? "novedad" : "novedades"}
              </span>
            )}
            {go}
          </a>
          <a href="/servicios" className={row}>
            <span className="flex-1">Servicios y precios</span>
            {go}
          </a>
          <a href="/mi-cuenta" className={row}>
            <span className="flex-1">Mi cuenta</span>
            {go}
          </a>
        </nav>
      </div>
    </>
  );
}

// La portada de Caro: su día y su panel. No ofrece reservar: ella agenda desde la agenda.
function Caro({ user, now }: { user: PublicUser; now: Date }) {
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
      <Welcome title={greeting(now, user.name)}>{line && keepTimes(line)}</Welcome>
      <div className={actions}>
        <a href="/admin/agenda" className="btn">
          Ver mi agenda
        </a>
        <nav aria-label="Panel" className="grid grid-cols-3 gap-2.5">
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

const realClock = () => new Date();

// La portada según quién entra: sin cuenta, una clienta o Caro.
export function Home({
  browser = browserPush,
  clock = realClock,
}: {
  browser?: PushBrowser;
  // Se puede fijar para los tests.
  clock?: () => Date;
}) {
  const [user, setUser] = useState<PublicUser | null | undefined>(undefined);
  const [unread, setUnread] = useState(0);
  // De quién son los avisos de este dispositivo, cuando entra una clienta.
  const device = useRef<ReturnType<typeof keepSubscribed>>(undefined);
  const [logoutError, setLogoutError] = useState<string>();
  const [now] = useState(clock);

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

  const column = "flex flex-col gap-7 md:gap-9 lg:gap-8";
  if (!user) {
    return (
      <div className={`${column} ${user === undefined ? "session-unknown" : ""}`}>
        <Visitor deleted={user === null && accountDeleted()} />
      </div>
    );
  }

  return (
    <div className={column}>
      {user.role === "admin" ? (
        <Caro user={user} now={now} />
      ) : (
        <Client user={user} unread={unread} now={now} />
      )}
      <div className="-mt-2 flex justify-center gap-3 lg:w-88">
        {user.role === "admin" && (
          <a href="/admin/cuenta" className="btn-text">
            Mi cuenta
          </a>
        )}
        <button type="button" onClick={() => void logout(user.role)} className="btn-text">
          Salir
        </button>
      </div>
      {logoutError && (
        <p role="alert" className="text-center text-danger lg:w-88">
          {logoutError}
        </p>
      )}
    </div>
  );
}
