import { EARLIEST_OPENING, LATEST_CLOSING } from "@caro/shared";
import { toMinutes } from "../lib/day-plan";

const FIRST = toMinutes(EARLIEST_OPENING);
const SPAN = toMinutes(LATEST_CLOSING) - FIRST;

// Un horario dibujado: qué parte del día posible se atiende.
export function HoursBar({ opensAt, closesAt }: { opensAt: string; closesAt: string }) {
  const left = ((toMinutes(opensAt) - FIRST) / SPAN) * 100;
  const width = ((toMinutes(closesAt) - toMinutes(opensAt)) / SPAN) * 100;
  return (
    <div aria-hidden="true" className="relative h-2.5 rounded-full bg-surface-alt">
      <span
        className="absolute inset-y-0 rounded-full bg-primary transition-[left,width] duration-250 motion-reduce:transition-none"
        style={{ left: `${left}%`, width: `${width}%` }}
      />
    </div>
  );
}
