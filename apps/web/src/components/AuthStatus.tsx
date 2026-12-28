import type { PublicUser } from "@caro/shared";
import { useEffect, useRef, useState } from "react";
import { api, logoutErrorMessage } from "../lib/api";
import { browserPush, forgetDevice, keepSubscribed, type PushBrowser } from "../lib/push";
import { PushToggle } from "./PushToggle";

// Después de borrar la cuenta (RF22), Mis citas trae a la clienta aquí con ?cuenta=borrada.
function accountDeleted(): boolean {
  return new URLSearchParams(window.location.search).get("cuenta") === "borrada";
}

// Lo que Caro maneja. No tiene "Mis citas": ella no se agenda a sí misma.
const PANEL = [
  { href: "/admin/agenda", label: "Ver agenda" },
  { href: "/admin/clientas", label: "Clientas" },
  { href: "/admin/servicios", label: "Administrar servicios" },
  { href: "/admin/horario", label: "Horario y reglas" },
];

const link =
  "flex min-h-12 items-center justify-center gap-2 rounded-xl border border-line px-4 py-2 text-center text-base leading-tight font-medium text-ink";
// Acciones de menos peso: texto subrayado, con el área de toque de un botón.
const quiet = "flex min-h-11 items-center text-sm text-muted underline";

// Muestra los enlaces de ingreso o, si hay sesión, el saludo y el botón para salir.
export function AuthStatus({ browser = browserPush }: { browser?: PushBrowser }) {
  const [user, setUser] = useState<PublicUser | null | undefined>(undefined);
  const [unread, setUnread] = useState(0);
  // De quién son los avisos de este dispositivo, cuando entra una clienta.
  const device = useRef<ReturnType<typeof keepSubscribed>>(undefined);
  const [logoutError, setLogoutError] = useState<string>();

  useEffect(() => {
    void api.me().then((result) => {
      setUser(result.ok ? result.data.user : null);
      if (!result.ok) return;
      setUnread(result.data.unreadNotices);
      if (result.data.user.role === "client") device.current = keepSubscribed(browser);
    });
  }, [browser]);

  // Solo se muestra como "afuera" si el servidor confirmó que cerró la sesión; si no,
  // la cookie sigue valiendo y hay que decírselo a la clienta.
  async function logout() {
    // El celular puede quedar en otras manos: los avisos de sus citas no siguen llegando acá. Los de
    // Caro sí, porque los apaga ella con su botón. Se confirma de quién es antes de salir, que
    // después ya no hay sesión; si no se sabe, no se toca.
    const owner =
      user?.role === "client"
        ? ((await device.current) ?? (await keepSubscribed(browser)))
        : undefined;
    const result = await api.logout();
    if (result.ok) {
      if (owner === "mine") void forgetDevice(browser);
      setLogoutError(undefined);
      setUser(null);
    } else {
      setLogoutError(logoutErrorMessage);
    }
  }

  // Mientras se consulta la sesión se reserva el espacio para que la página no salte.
  if (user === undefined) return <div className="h-12" aria-hidden="true" />;

  if (user) {
    return (
      <div className="flex flex-col items-center gap-3">
        <p>
          Hola, <span className="font-medium">{user.name}</span>.
        </p>
        {user.role === "client" ? (
          <a
            href="/mis-citas"
            aria-label={
              unread > 0
                ? `Mis citas, ${unread} ${unread === 1 ? "novedad" : "novedades"}`
                : undefined
            }
            className={link}
          >
            Mis citas
            {unread > 0 && (
              <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-accent px-1.5 text-sm text-canvas">
                {unread}
              </span>
            )}
          </a>
        ) : (
          <>
            <nav aria-label="Panel" className="grid w-full grid-cols-2 gap-3">
              {PANEL.map(({ href, label }) => (
                <a key={href} href={href} className={link}>
                  {label}
                </a>
              ))}
            </nav>
            <PushToggle />
          </>
        )}
        <div className="flex gap-6">
          {user.role === "admin" && (
            <a href="/mi-cuenta" className={quiet}>
              Mi cuenta
            </a>
          )}
          <button type="button" onClick={() => void logout()} className={quiet}>
            Salir
          </button>
        </div>
        {logoutError && (
          <p role="alert" className="text-sm text-danger">
            {logoutError}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {accountDeleted() && (
        <p
          role="status"
          className="rounded-xl bg-success-soft px-4 py-3 text-center text-sm text-success"
        >
          Tu cuenta fue borrada.
        </p>
      )}
      <div className="flex flex-col gap-3 sm:flex-row sm:justify-center">
        <a
          href="/registro"
          className="flex h-12 items-center justify-center rounded-xl bg-primary hover:bg-primary-hover px-6 text-base font-medium text-on-primary"
        >
          Crear cuenta
        </a>
        <a
          href="/ingreso"
          className="flex h-12 items-center justify-center rounded-xl border border-line px-6 text-base font-medium text-ink"
        >
          Ingresar
        </a>
      </div>
    </div>
  );
}
