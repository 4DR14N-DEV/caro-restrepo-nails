import { changePasswordSchema, deleteAccountSchema, formatPhone, phoneSchema } from "@caro/shared";
import { useState, type SubmitEvent } from "react";
import { api, formErrorMessage } from "../lib/api";
import { browserPush, keepSubscribed } from "../lib/push";
import { rememberSession } from "../lib/session";
import { Icon } from "./Icon";
import { Sheet } from "./Sheet";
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

// Borrar la cuenta (RF22). No se puede deshacer: se confirma escribiendo el celular de la cuenta, y
// la contraseña la revisa el servidor.
function DeleteAccountSheet({ phone, onCancel }: { phone: string; onCancel: () => void }) {
  const [typed, setTyped] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const matches = phoneSchema.safeParse(typed).data === phone;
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
    <Sheet
      title="¿Borrar tu cuenta?"
      onClose={onCancel}
      footer={
        <div className="flex flex-col gap-2.5">
          <button
            type="submit"
            form="borrar-cuenta"
            disabled={busy || !matches}
            className="btn btn-danger-solid w-full"
          >
            {busy ? "Borrando…" : "Borrar mi cuenta para siempre"}
          </button>
          <button type="button" onClick={onCancel} disabled={busy} className="btn-line w-full">
            No, la conservo
          </button>
        </div>
      }
    >
      <form
        id="borrar-cuenta"
        noValidate
        onSubmit={(event) => void remove(event)}
        className="flex flex-col gap-5"
      >
        <p className="rounded-lg bg-danger-soft px-4 py-3.5 text-danger">
          Se borran tu nombre y tu celular, y se cancelan tus citas próximas. Tus citas pasadas
          quedan sin tus datos. Esto no se puede deshacer.
        </p>
        <TextField
          label="Escribe tu celular para confirmar"
          type="tel"
          inputMode="numeric"
          autoComplete="off"
          placeholder={formatPhone(phone)}
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
        />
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
      </form>
    </Sheet>
  );
}

const row = "list-row tap-row min-h-18 text-lg";

// Lo que se puede hacer con la cuenta: cambiar la contraseña, leer la política, salir y, las
// clientas, borrarla (la de Caro no se borra).
export function MyAccount({
  phone,
  canDelete,
  onLogout,
}: {
  phone: string;
  canDelete: boolean;
  onLogout: () => void;
}) {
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
          <span className="go">
            <Icon name="next" size={17} weight={2} />
          </span>
        </button>
      )}
      {changed && (
        <p role="status" className="mb-5 rounded-md bg-success-soft px-4 py-3 text-success">
          Tu contraseña cambió. Cerramos tus otras sesiones abiertas.
        </p>
      )}
      <a href="/politica-de-datos" className={row}>
        <span className="flex-1">Política de datos</span>
        <span className="go">
          <Icon name="next" size={17} weight={2} />
        </span>
      </a>
      <button type="button" onClick={onLogout} className={`${row} border-b border-line`}>
        <span className="flex-1">Salir</span>
        <span className="go">
          <Icon name="exit" size={17} weight={2} />
        </span>
      </button>
      {canDelete && (
        <button
          type="button"
          onClick={() => setDeleting(true)}
          className="btn-line btn-danger mt-7 w-full sm:w-auto"
        >
          Borrar mi cuenta
        </button>
      )}
      {deleting && <DeleteAccountSheet phone={phone} onCancel={() => setDeleting(false)} />}
    </section>
  );
}
