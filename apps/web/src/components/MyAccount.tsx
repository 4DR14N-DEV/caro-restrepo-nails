import { changePasswordSchema, deleteAccountSchema } from "@caro/shared";
import { useState, type SubmitEvent } from "react";
import { api, formErrorMessage } from "../lib/api";
import { browserPush, keepSubscribed } from "../lib/push";
import { rememberSession } from "../lib/session";
import { Icon } from "./Icon";
import { TextField } from "./TextField";

// Sin sesión se ingresa primero y después se vuelve aquí.
const LOGIN_URL = `/ingreso?next=${encodeURIComponent("/mi-cuenta")}`;

const mismatchMessage = "Las contraseñas no coinciden.";

type Errors = Partial<Record<"currentPassword" | "newPassword" | "repeat", string>>;

// Cambiar la contraseña con la actual (S10). La sesión de este navegador sigue.
function ChangePasswordForm({ onDone, onCancel }: { onDone: () => void; onCancel: () => void }) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [repeat, setRepeat] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [problem, setProblem] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function save(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setProblem(undefined);
    const parsed = changePasswordSchema.safeParse({ currentPassword, newPassword });
    const found: Errors = {};
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const field = issue.path[0] as keyof Errors;
        found[field] ??= issue.message;
      }
    }
    if (repeat !== newPassword) found.repeat = mismatchMessage;
    setErrors(found);
    if (!parsed.success || found.repeat) return;

    setBusy(true);
    const result = await api.changePassword(parsed.data);
    setBusy(false);
    if (result.ok) return onDone();
    if (result.status === 401) return window.location.replace(LOGIN_URL);
    if (result.fields?.currentPassword || result.fields?.newPassword) {
      return setErrors({
        currentPassword: result.fields.currentPassword,
        newPassword: result.fields.newPassword,
      });
    }
    setProblem(formErrorMessage(result));
  }

  return (
    <form
      onSubmit={(event) => void save(event)}
      noValidate
      className="flex flex-col gap-5 border-t border-line py-6"
    >
      <TextField
        label="Contraseña actual"
        type="password"
        autoComplete="current-password"
        value={currentPassword}
        onChange={(event) => setCurrentPassword(event.target.value)}
        error={errors.currentPassword}
      />
      <TextField
        label="Contraseña nueva"
        type="password"
        autoComplete="new-password"
        hint="Al menos 8 caracteres."
        value={newPassword}
        onChange={(event) => setNewPassword(event.target.value)}
        error={errors.newPassword}
      />
      <TextField
        label="Repite la contraseña nueva"
        type="password"
        autoComplete="new-password"
        value={repeat}
        onChange={(event) => setRepeat(event.target.value)}
        error={errors.repeat}
      />
      {problem && (
        <p role="alert" className="text-danger">
          {problem}
        </p>
      )}
      <div className="flex gap-3">
        <button type="submit" disabled={busy} className="btn min-h-12.5 flex-1 px-4 text-base">
          {busy ? "Guardando…" : "Guardar contraseña"}
        </button>
        <button type="button" onClick={onCancel} disabled={busy} className="btn-line">
          Cancelar
        </button>
      </div>
    </form>
  );
}

// Borrar la cuenta (RF22), confirmando con la contraseña en la misma página.
function DeleteAccountForm({ onCancel }: { onCancel: () => void }) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [error, setError] = useState<string>();
  const [problem, setProblem] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function remove(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setProblem(undefined);
    const parsed = deleteAccountSchema.safeParse({ currentPassword });
    if (!parsed.success) return setError(parsed.error.issues[0]?.message);
    setError(undefined);

    setBusy(true);
    const result = await api.deleteAccount(parsed.data);
    setBusy(false);
    // Ya no hay sesión: al inicio, con el aviso.
    if (result.ok) {
      rememberSession(false);
      return window.location.replace("/?cuenta=borrada");
    }
    if (result.status === 401) return window.location.replace(LOGIN_URL);
    if (result.fields?.currentPassword) return setError(result.fields.currentPassword);
    setProblem(formErrorMessage(result));
  }

  return (
    <form
      onSubmit={(event) => void remove(event)}
      noValidate
      className="mt-6 flex flex-col gap-4 rounded-lg bg-danger-soft p-5"
    >
      <p className="text-danger">
        Se borran tu nombre y tu celular, y se cancelan tus citas próximas. Tus citas pasadas quedan
        sin tus datos. Esto no se puede deshacer.
      </p>
      <TextField
        label="Tu contraseña"
        type="password"
        autoComplete="current-password"
        value={currentPassword}
        onChange={(event) => setCurrentPassword(event.target.value)}
        error={error}
      />
      {problem && (
        <p role="alert" className="text-danger">
          {problem}
        </p>
      )}
      <div className="flex flex-col gap-3">
        <button
          type="submit"
          disabled={busy}
          className="btn bg-danger text-base text-on-danger hover:bg-danger hover:opacity-90"
        >
          {busy ? "Borrando…" : "Borrar mi cuenta definitivamente"}
        </button>
        <button type="button" onClick={onCancel} disabled={busy} className="btn-line">
          Cancelar
        </button>
      </div>
    </form>
  );
}

const row = "list-row min-h-18 text-lg";

// Lo que se puede hacer con la cuenta: cambiar la contraseña, leer la política, salir y, las
// clientas, borrarla (la de Caro no se borra).
export function MyAccount({ canDelete, onLogout }: { canDelete: boolean; onLogout: () => void }) {
  const [changing, setChanging] = useState(false);
  const [changed, setChanged] = useState(false);
  const [deleting, setDeleting] = useState(false);

  return (
    <section aria-label="Tu cuenta">
      {changing ? (
        <ChangePasswordForm
          onDone={() => {
            setChanging(false);
            setChanged(true);
            // El cambio saca todos los dispositivos de los avisos: este sigue.
            void keepSubscribed(browserPush);
          }}
          onCancel={() => setChanging(false)}
        />
      ) : (
        <button
          type="button"
          onClick={() => {
            setChanging(true);
            setChanged(false);
          }}
          className={row}
        >
          <span className="flex-1">Cambiar contraseña</span>
          <Icon name="next" />
        </button>
      )}
      {changed && (
        <p role="status" className="mb-5 rounded-md bg-success-soft px-4 py-3 text-success">
          Tu contraseña cambió. Cerramos tus otras sesiones abiertas.
        </p>
      )}
      <a href="/politica-de-datos" className={row}>
        <span className="flex-1">Política de datos</span>
        <Icon name="next" />
      </a>
      <button type="button" onClick={onLogout} className={`${row} border-b border-line`}>
        Salir
      </button>
      {canDelete &&
        (deleting ? (
          <DeleteAccountForm onCancel={() => setDeleting(false)} />
        ) : (
          <button
            type="button"
            onClick={() => setDeleting(true)}
            className="btn-text mt-6 text-muted"
          >
            Borrar mi cuenta
          </button>
        ))}
    </section>
  );
}
