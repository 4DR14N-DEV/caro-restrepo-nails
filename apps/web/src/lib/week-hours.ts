import { joinNames, type WeekdayHours } from "@caro/shared";

// Los días con el mismo horario van juntos: "Lunes a viernes, de 9 a 7".

export interface HoursGroup {
  weekdays: number[];
  opensAt: string | null;
  closesAt: string | null;
}

const NAMES = ["", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

export const weekdayName = (weekday: number) => NAMES[weekday] ?? "";

export function groupHours(hours: readonly WeekdayHours[]): HoursGroup[] {
  const groups: HoursGroup[] = [];
  for (const { weekday, opensAt, closesAt } of [...hours].sort((a, b) => a.weekday - b.weekday)) {
    const same = groups.find((group) => group.opensAt === opensAt && group.closesAt === closesAt);
    if (same) same.weekdays.push(weekday);
    else groups.push({ weekdays: [weekday], opensAt, closesAt });
  }
  return groups;
}

// [1,2,3,4,5] → "Lunes a viernes"; [1,3] → "Lunes y miércoles"; [1,2,3,5] → "Lunes a miércoles y
// viernes". Dos días seguidos no son un tramo: "Lunes y martes".
export function daysLabel(weekdays: readonly number[]): string {
  const runs: number[][] = [];
  for (const weekday of weekdays) {
    const last = runs.at(-1);
    if (last && last.at(-1) === weekday - 1) last.push(weekday);
    else runs.push([weekday]);
  }
  const names = runs.flatMap((run) =>
    run.length > 2
      ? [`${weekdayName(run[0] ?? 0)} a ${weekdayName(run.at(-1) ?? 0)}`]
      : run.map(weekdayName),
  );
  const text = joinNames(names);
  return text.charAt(0).toUpperCase() + text.slice(1);
}
