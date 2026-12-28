interface Props {
  appointment: { id: string; googleCalendarUrl: string | null };
  // En las tarjetas de "Mis citas" son enlaces de texto, para no competir con los botones.
  compact?: boolean;
}

// En iPhone, iPad y Mac el archivo abre directo el calendario del equipo. El iPad se presenta
// como una Mac.
const isApple = () => /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent);

const button =
  "flex h-12 items-center justify-center rounded-xl border border-line px-6 text-base font-medium text-ink";
const link = "flex min-h-11 items-center justify-center text-sm text-muted underline";

// Agregar la cita al calendario: primero la opción más cómoda en el equipo de la clienta y,
// debajo, la otra.
export function AddToCalendar({ appointment, compact = false }: Props) {
  const { id, googleCalendarUrl } = appointment;
  if (!googleCalendarUrl) return null;

  const google = { href: googleCalendarUrl, target: "_blank", rel: "noopener noreferrer" };
  const file = { href: `/api/appointments/${id}/calendar.ics` };
  const [first, second] = isApple()
    ? [
        { ...file, label: "Agregar a mi calendario" },
        { ...google, label: "Usar Google Calendar" },
      ]
    : [
        { ...google, label: "Agregar a Google Calendar" },
        { ...file, label: "Otro calendario" },
      ];

  return (
    <div className={compact ? "flex flex-wrap gap-x-5" : "flex flex-col gap-1"}>
      {[first, second].map(({ label, ...props }, index) => (
        <a key={label} {...props} className={index === 0 && !compact ? button : link}>
          {label}
        </a>
      ))}
    </div>
  );
}
