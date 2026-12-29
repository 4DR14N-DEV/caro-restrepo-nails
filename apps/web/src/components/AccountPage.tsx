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
// política de datos y salir. Las clientas también pueden borrar su cuenta.
export function AccountPage({ browser = browserPush }: { browser?: PushBrowser }) {
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [logoutError, setLogoutError] = useState<string>();

  const fetchMe = useCallback(async () => {
    setLoad({ state: "loading" });
    const me = await api.me();
    if (me.ok) return setLoad({ state: "ready", user: me.data.user });
    if (me.status === 401) return window.location.replace(LOGIN_URL);
    setLoad({ state: "error", error: me.error });
  }, []);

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
    <>
      <p className="mt-2 mb-6.5 text-muted">
        {name}, {formatPhone(phone)}
      </p>
      <PushToggle audience={role} browser={browser} />
      <MyAccount canDelete={role === "client"} onLogout={() => void logout()} />
      {logoutError && (
        <p role="alert" className="mt-4 text-danger">
          {logoutError}
        </p>
      )}
    </>
  );
}
