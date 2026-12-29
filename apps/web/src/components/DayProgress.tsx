import { bogotaDate, formatPrice } from "@caro/shared";
import { dayTotal, type DayPlan } from "../lib/day-plan";
import { isOver } from "./DayTimeline";

const visits = (count: number) => `${count} ${count === 1 ? "cita" : "citas"}`;

// Cuántas citas van y cuántas faltan, y cuánto suma el día.
export function DayProgress({ plan, now }: { plan: DayPlan; now: Date }) {
  const total = plan.appointments.length;
  if (total === 0) return null;
  const done = plan.appointments.filter((appointment) => isOver(appointment, now)).length;
  const today = plan.date === bogotaDate(now);
  return (
    <div>
      {today && (
        <div aria-hidden="true" className="mb-2.5 flex gap-1.5">
          {plan.appointments.map((appointment, index) => (
            <span
              key={appointment.id}
              className={`h-1 flex-1 rounded-full ${index < done ? "bg-primary" : "bg-line"}`}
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
