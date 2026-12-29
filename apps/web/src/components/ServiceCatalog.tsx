import { selectionSummary, summarize, type PublicService } from "@caro/shared";
import { useCallback, useEffect, useState } from "react";
import { api } from "../lib/api";
import { BirdScreen } from "./BirdScreen";
import { Loading } from "./Loading";
import { LoadProblem } from "./LoadProblem";
import { ServicePicker } from "./ServicePicker";

type Load =
  | { state: "loading" }
  | { state: "error"; error: string }
  | { state: "ready"; services: PublicService[] };

// Catálogo público: los servicios activos, y cuánto suman los que se marcan. Con ellos se sigue a
// reservar, ya elegidos.
export function ServiceCatalog() {
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());

  const fetchServices = useCallback(async () => {
    setLoad({ state: "loading" });
    const result = await api.services();
    setLoad(
      result.ok
        ? { state: "ready", services: result.data.services }
        : { state: "error", error: result.error },
    );
  }, []);

  useEffect(() => {
    void fetchServices();
  }, [fetchServices]);

  function toggle(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  if (load.state === "loading") return <Loading label="Cargando los servicios" rows={6} />;
  if (load.state === "error") {
    return (
      <LoadProblem
        what="los servicios"
        error={load.error}
        onRetry={() => void fetchServices()}
        contact
      />
    );
  }
  if (load.services.length === 0) {
    return <BirdScreen title="Muy pronto">Pronto publicaremos los servicios.</BirdScreen>;
  }

  const chosen = load.services.filter((service) => selected.has(service.id));
  const query = new URLSearchParams({ servicios: chosen.map(({ id }) => id).join(",") });

  return (
    <>
      <ServicePicker services={load.services} selected={selected} onToggle={toggle} />
      <div className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-canvas pt-3.5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <div className="mx-auto max-w-md px-5">
          <p role="status" className="mb-3 text-center">
            {chosen.length === 0
              ? "Todavía no eliges ninguno"
              : selectionSummary(summarize(chosen))}
          </p>
          <a href={chosen.length === 0 ? "/reservar" : `/reservar?${query}`} className="btn">
            Elegir día y hora
          </a>
        </div>
      </div>
    </>
  );
}
