import type { PublicUser } from "@caro/shared";
import { useCallback, useEffect, useState } from "react";
import { api } from "../lib/api";
import { MyAccount } from "./MyAccount";
import { PushToggle } from "./PushToggle";

const LOGIN_URL = `/ingreso?next=${encodeURIComponent("/mi-cuenta")}`;

type Load =
  { state: "loading" } | { state: "error"; message: string } | { state: "ready"; user: PublicUser };

// "Mi cuenta" en su propia página, para Caro. Las clientas la tienen al final de "Mis citas".
export function AccountPage() {
  const [load, setLoad] = useState<Load>({ state: "loading" });

  const fetchMe = useCallback(async () => {
    setLoad({ state: "loading" });
    const me = await api.me();
    if (me.ok) return setLoad({ state: "ready", user: me.data.user });
    if (me.status === 401) return window.location.replace(LOGIN_URL);
    setLoad({
      state: "error",
      message:
        me.error === "network"
          ? "No pudimos cargar tu cuenta. Revisa tu internet e inténtalo de nuevo."
          : "No pudimos cargar tu cuenta. Inténtalo de nuevo en un momento.",
    });
  }, []);

  useEffect(() => {
    void fetchMe();
  }, [fetchMe]);

  if (load.state === "loading") return <p className="text-muted">Cargando tu cuenta…</p>;
  if (load.state === "error") {
    return (
      <div className="flex flex-col items-start gap-3">
        <p role="alert" className="text-danger">
          {load.message}
        </p>
        <button
          type="button"
          onClick={() => void fetchMe()}
          className="h-12 rounded-xl border border-line px-6 text-base font-medium text-ink"
        >
          Reintentar
        </button>
      </div>
    );
  }
  const admin = load.user.role === "admin";
  return (
    <>
      {admin && <PushToggle />}
      <MyAccount canDelete={!admin} titled={false} />
    </>
  );
}
