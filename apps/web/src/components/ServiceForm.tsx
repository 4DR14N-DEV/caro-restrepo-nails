import {
  formatDuration,
  formatPrice,
  serviceInputSchema,
  SERVICE_LIMITS,
  type AdminService,
  type ServiceData,
} from "@caro/shared";
import { useState, type SubmitEvent } from "react";
import { formErrorMessage, type ApiResult } from "../lib/api";
import { fieldErrors } from "../lib/forms";
import { Nail } from "./Nail";
import { NumberStepper } from "./NumberStepper";
import { Sheet } from "./Sheet";
import { TextField } from "./TextField";

interface Props {
  // Sin servicio es un alta; con servicio, una edición con sus datos precargados.
  service?: AdminService | undefined;
  save: (data: ServiceData) => Promise<ApiResult<{ service: AdminService }>>;
  onSaved: (service: AdminService) => void;
  onCancel: () => void;
}

// Crear o editar un servicio en una hoja, viendo cómo le queda a la clienta.
export function ServiceForm({ service, save, onSaved, onCancel }: Props) {
  const [name, setName] = useState(service?.name ?? "");
  const [priceCop, setPrice] = useState(service?.priceCop ?? Number.NaN);
  const [durationMinutes, setDuration] = useState(service?.durationMinutes ?? 60);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string>();
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    // Se valida en el navegador con el mismo esquema que usa la API.
    const parsed = serviceInputSchema.safeParse({ name, priceCop, durationMinutes });
    if (!parsed.success) {
      setFields(fieldErrors(parsed.error.issues));
      setFormError(undefined);
      return;
    }

    setSubmitting(true);
    const result = await save(parsed.data);
    setSubmitting(false);

    if (result.ok) {
      onSaved(result.data.service);
    } else if (result.fields) {
      setFields(result.fields);
      setFormError(undefined);
    } else {
      setFields({});
      setFormError(formErrorMessage(result));
    }
  }

  const { priceCop: price, durationMinutes: duration } = SERVICE_LIMITS;
  const detail = [
    Number.isFinite(durationMinutes) && formatDuration(durationMinutes),
    Number.isFinite(priceCop) && formatPrice(priceCop),
  ].filter(Boolean);

  return (
    <Sheet
      title={service ? "Editar servicio" : "Nuevo servicio"}
      onClose={onCancel}
      footer={
        <button type="submit" form="servicio" disabled={submitting} className="btn w-full">
          {submitting ? "Guardando…" : "Guardar"}
        </button>
      }
    >
      <div className="mb-5 flex items-center gap-4.5">
        <Nail service={name} painted className="h-24 w-11.5" />
        <p className="leading-snug text-muted">
          Así lo ve tu clienta:
          <br />
          <span className="text-lg text-ink">{name.trim() || "El nombre del servicio"}</span>
          <br />
          {detail.join(", ")}
        </p>
      </div>
      <form
        id="servicio"
        noValidate
        onSubmit={(event) => void handleSubmit(event)}
        className="flex flex-col gap-4.5"
      >
        {formError && (
          <p role="alert" className="rounded-md bg-danger-soft px-4 py-3 text-danger">
            {formError}
          </p>
        )}
        <TextField
          label="Nombre"
          name="name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={SERVICE_LIMITS.name.max}
          required
          error={fields.name}
        />
        <NumberStepper
          label="Precio (pesos)"
          value={priceCop}
          onChange={setPrice}
          format={formatPrice}
          step={5000}
          min={price.min}
          max={price.max}
          error={fields.priceCop}
        />
        <NumberStepper
          label="Duración (minutos)"
          value={durationMinutes}
          onChange={setDuration}
          format={formatDuration}
          step={15}
          min={duration.min}
          max={duration.max}
          error={fields.durationMinutes}
        />
        {service && (
          <p className="text-[0.9375rem] text-muted">
            Las citas ya reservadas conservan su precio y su hora.
          </p>
        )}
      </form>
    </Sheet>
  );
}
