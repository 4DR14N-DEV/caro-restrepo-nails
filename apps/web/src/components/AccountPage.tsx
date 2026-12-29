import { formatPhone, type PublicUser } from "@caro/shared";
import { useCallback, useEffect, useState } from "react";
import { api, logoutErrorMessage } from "../lib/api";
import { browserPush, type PushBrowser } from "../lib/push";
import { signOut } from "../lib/session";
import { LoadProblem } from "./LoadProblem";
import { Loading } from "./Loading";
import { MyAccount } from "./MyAccount";
import { PushToggle } from "./PushToggle";

const LOGIN_URL = `/ingreso?next=${encodeURIComponent("/mi-cuenta")}`;

type Load =
  { state: "loading" } | { state: "error"; error: string } | { state: "ready"; user: PublicUser };

// "Mi cuenta", para las clientas y para Caro: los avisos de este dispositivo, la contraseña, la
// política de datos y salir. Las clientas también pueden borrar su cuenta. La de Caro vive en su
// panel (`panel`), con el menú al lado: si llega a la otra, se la lleva ahí.
export function AccountPage({
  browser = browserPush,
  panel = false,
}: {
  browser?: PushBrowser;
  panel?: boolean;
}) {
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [logoutError, setLogoutError] = useState<string>();

  const fetchMe = useCallback(async () => {
    setLoad({ state: "loading" });
    const me = await api.me();
    if (me.ok) {
      const { user } = me.data;
      if (panel !== (user.role === "admin")) {
        return window.location.replace(user.role === "admin" ? "/admin/cuenta" : "/mi-cuenta");
      }
      return setLoad({ state: "ready", user });
    }
    if (me.status === 401) return window.location.replace(LOGIN_URL);
    setLoad({ state: "error", error: me.error });
  }, [panel]);

  useEffect(() => {
    void fetchMe();
  }, [fetchMe]);

  if (load.state === "loading") return <Loading label="Cargando tu cuenta" />;
  if (load.state === "error") {
    return <LoadProblem what="tu cuenta" error={load.error} onRetry={() => void fetchMe()} />;
  }

  const { name, phone, role } = load.user;
  async function logout() {
    if (await signOut(role, browser)) window.location.assign("/");
    else setLogoutError(logoutErrorMessage);
  }

  return (
    <div className="lg:grid lg:grid-cols-[17rem_minmax(0,1fr)] lg:items-start lg:gap-16">
      <div className="mb-6 flex items-center gap-4 rounded-xl bg-soft/60 px-5 py-4.5 lg:mb-0 lg:flex-col lg:py-9 lg:text-center">
        <span
          aria-hidden="true"
          className="display grid size-15 shrink-0 place-items-center rounded-full bg-primary text-3xl leading-none text-on-primary lg:size-22 lg:text-5xl"
        >
          {name.trim()[0]?.toUpperCase()}
        </span>
        <p className="leading-snug">
          <span className="display text-2xl leading-tight">{name}</span>
          <br />
          <span className="text-muted">{formatPhone(phone)}</span>
        </p>
      </div>
      <div>
        <PushToggle audience={role} browser={browser} />
        <MyAccount phone={phone} canDelete={role === "client"} onLogout={() => void logout()} />
        {logoutError && (
          <p role="alert" className="mt-4 text-danger">
            {logoutError}
          </p>
        )}
      </div>
    </div>
  );
}
