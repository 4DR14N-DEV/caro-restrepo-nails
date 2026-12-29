import type { VisitState } from "../lib/day-plan";
import { Icon, type IconName } from "./Icon";

const MARKS: Record<
  Exclude<VisitState, "next">,
  { label: string; icon: IconName; tone: string }
> = {
  now: { label: "Ahora", icon: "services", tone: "bg-primary text-on-primary" },
  done: { label: "Completada", icon: "check", tone: "bg-done text-on-done" },
  missed: { label: "No asistió", icon: "close", tone: "bg-missed text-on-missed" },
  cancelled: { label: "Cancelada", icon: "close", tone: "bg-missed text-on-missed" },
  unmarked: { label: "Por marcar", icon: "question", tone: "bg-unknown text-ink" },
};

// Los colores de cada estado en la agenda, para el fondo de una cita.
export const VISIT_TONES: Record<VisitState, string> = {
  next: "border-transparent bg-soft text-ink",
  now: "border-primary bg-soft text-ink",
  done: "border-done-line bg-done text-on-done",
  missed: "border-missed-line bg-missed text-on-missed",
  cancelled: "border-missed-line bg-missed text-on-missed",
  unmarked: "border-unknown-line bg-unknown text-ink",
};

// El estado de una cita, con su ícono y su nombre: nunca solo con el color. Las que vienen no llevan
// ninguno.
export function VisitMark({ state, compact = false }: { state: VisitState; compact?: boolean }) {
  if (state === "next") return null;
  const { label, icon, tone } = MARKS[state];
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 rounded-full text-[0.8125rem] font-medium ${
        compact ? "" : `px-2.5 py-1 ${tone}`
      }`}
    >
      <Icon name={icon} size={16} weight={2.2} />
      {label}
    </span>
  );
}
