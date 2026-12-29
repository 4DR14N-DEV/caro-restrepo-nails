import { formatDuration, formatPrice, type AdminService, type ServiceData } from "@caro/shared";
import { useCallback, useEffect, useState } from "react";
import { api, type ApiResult } from "../lib/api";
import { Icon } from "./Icon";
import { Loading } from "./Loading";
import { LoadProblem } from "./LoadProblem";
import { Nail } from "./Nail";
import { PanelGate } from "./PanelGate";
import { ServiceForm } from "./ServiceForm";
import { Switch } from "./Switch";

type Load =
  | { state: "loading" }
  | { state: "signed-out" }
  | { state: "forbidden" }
  | { state: "error"; error: string }
  | { state: "ready"; services: AdminService[] };

// Qué formulario está abierto: ninguno, uno para crear o uno para editar un servicio.
type Editing = null | "new" | string;

// Panel de Caro: los servicios como los ve la clienta, con un interruptor para mostrarlos u
// ocultarlos. Tocar uno lo edita.
export function AdminServices() {
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [editing, setEditing] = useState<Editing>(null);
  const [toggleError, setToggleError] = useState<string>();
  // El que se está prendiendo o apagando: su interruptor espera la respuesta.
  const [toggling, setToggling] = useState<string>();

  // Sin sesión (venció) o sin permiso: ninguna acción del panel puede funcionar, así que
  // se muestra ese estado en vez de pedir que reintente.
  const lostAccess = useCallback((result: ApiResult<unknown>): boolean => {
    if (result.ok || (result.status !== 401 && result.status !== 403)) return false;
    setLoad({ state: result.status === 401 ? "signed-out" : "forbidden" });
    return true;
  }, []);

  const fetchServices = useCallback(async () => {
    setLoad({ state: "loading" });
    const result = await api.adminServices();
    if (result.ok) setLoad({ state: "ready", services: result.data.services });
    else if (!lostAccess(result)) setLoad({ state: "error", error: result.error });
  }, [lostAccess]);

  useEffect(() => {
    void fetchServices();
  }, [fetchServices]);

  // Reemplaza un servicio en la lista, o lo agrega al final si es nuevo.
  function upsert(service: AdminService) {
    setLoad((current) => {
      if (current.state !== "ready") return current;
      const exists = current.services.some((item) => item.id === service.id);
      return {
        state: "ready",
        services: exists
          ? current.services.map((item) => (item.id === service.id ? service : item))
          : [...current.services, service],
      };
    });
  }

  async function toggleActive(service: AdminService) {
    setToggleError(undefined);
    setToggling(service.id);
    const result = await api.updateService(service.id, { active: !service.active });
    setToggling(undefined);
    if (result.ok) upsert(result.data.service);
    else if (!lostAccess(result))
      setToggleError(`No pudimos guardar el cambio de ${service.name}. Inténtalo de nuevo.`);
  }

  // Guardar desde el formulario: si se perdió el acceso, el panel cambia de estado.
  function guarded(save: (data: ServiceData) => Promise<ApiResult<{ service: AdminService }>>) {
    return async (data: ServiceData) => {
      const result = await save(data);
      lostAccess(result);
      return result;
    };
  }

  if (load.state === "loading") return <Loading label="Cargando los servicios" rows={6} />;
  if (load.state === "signed-out") return <PanelGate next="/admin/servicios" />;
  if (load.state === "forbidden") return <PanelGate />;
  if (load.state === "error") {
    return (
      <LoadProblem what="los servicios" error={load.error} onRetry={() => void fetchServices()} />
    );
  }

  const close = () => setEditing(null);
  const saved = (service: AdminService) => {
    upsert(service);
    close();
  };
  const open = load.services.find((service) => service.id === editing);

  return (
    <>
      <button
        type="button"
        onClick={() => setEditing("new")}
        className="btn-line mb-4.5 w-full lg:w-auto lg:px-8"
      >
        <Icon name="plus" />
        Agregar servicio
      </button>

      {toggleError && (
        <p role="alert" className="mb-4 rounded-md bg-danger-soft px-4 py-3 text-danger">
          {toggleError}
        </p>
      )}

      <ul className="border-b border-line lg:grid lg:grid-cols-2 lg:gap-x-14">
        {load.services.map((service) => (
          <li key={service.id} className="list-row min-h-25 gap-3 py-1">
            <button
              type="button"
              onClick={() => setEditing(service.id)}
              className="flex min-h-22 min-w-0 flex-1 items-center gap-4.5 rounded-md text-left tap-row"
            >
              <Nail service={service.name} painted={service.active} />
              <span className="leading-snug">
                <span className="sr-only">Editar </span>
                <span className="text-lg">{service.name}</span>
                <br />
                <span className="text-muted">
                  {service.active
                    ? `${formatDuration(service.durationMinutes)}, ${formatPrice(service.priceCop)}`
                    : "Oculto"}
                </span>
              </span>
            </button>
            <Switch
              label={`Mostrar ${service.name}`}
              checked={service.active}
              disabled={toggling === service.id}
              onChange={() => void toggleActive(service)}
            />
          </li>
        ))}
      </ul>
      <a href="/servicios" className="btn-line mt-5 lg:w-auto lg:max-w-60">
        Ver como clienta
      </a>

      {editing === "new" && (
        <ServiceForm save={guarded(api.createService)} onSaved={saved} onCancel={close} />
      )}
      {open && (
        <ServiceForm
          key={open.id}
          service={open}
          save={guarded((data) => api.updateService(open.id, data))}
          onSaved={saved}
          onCancel={close}
        />
      )}
    </>
  );
}
