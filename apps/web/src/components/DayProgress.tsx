import { bogotaDate, formatPrice } from "@caro/shared";
import { dayTotal, visitState, type DayPlan, type VisitState } from "../lib/day-plan";

// Una rayita por cita, con el color de cómo va.
const BARS: Record<VisitState, string> = {
  next: "bg-line",
  now: "bg-primary",
  done: "bg-done-line",
  missed: "bg-missed-line",
  cancelled: "bg-missed-line",
  unmarked: "bg-unknown-line",
};

const visits = (count: number) => `${count} ${count === 1 ? "cita" : "citas"}`;

// Cuántas citas van y cuántas faltan, y cuánto suma el día.
export function DayProgress({ plan, now }: { plan: DayPlan; now: Date }) {
  const total = plan.appointments.length;
  if (total === 0) return null;
  const done = plan.appointments.filter(
    (appointment) => !["next", "now"].includes(visitState(appointment, now)),
  ).length;
  const today = plan.date === bogotaDate(now);
  return (
    <div>
      {today && (
        <div aria-hidden="true" className="mb-2.5 flex gap-1.5">
          {plan.appointments.map((appointment) => (
            <span
              key={appointment.id}
              className={`h-1.5 flex-1 rounded-full ${BARS[visitState(appointment, now)]}`}
            />
          ))}
        </div>
      )}
      <p className="font-semibold">
        {!today || done === 0
          ? `${visits(total)}.`
          : done === total
            ? `Terminaste: ${visits(total)}.`
            : `${visits(done)} ${done === 1 ? "hecha" : "hechas"} y ${total - done} por hacer.`}
      </p>
      <p className="text-muted">El día suma {formatPrice(dayTotal(plan))}</p>
    </div>
  );
}
