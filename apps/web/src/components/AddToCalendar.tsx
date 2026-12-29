interface Props {
  appointment: { id: string; googleCalendarUrl: string | null };
  // Sobre la tarjeta de color de la próxima cita, los botones llevan sus colores.
  onCard?: boolean;
}

// En iPhone, iPad y Mac el archivo abre directo el calendario del equipo. El iPad se presenta
// como una Mac.
const isApple = () => /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent);

// Agregar la cita al calendario: primero la opción más cómoda en el equipo de la clienta y,
// debajo, la otra.
export function AddToCalendar({ appointment, onCard = false }: Props) {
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
    <div className="flex flex-col gap-2.5">
      {[first, second].map(({ label, ...props }, index) => (
        <a
          key={label}
          {...props}
          className={
            index === 0
              ? onCard
                ? "btn on-card min-h-12.5 text-base"
                : "btn-line"
              : onCard
                ? "btn-line on-card-line"
                : "btn-text self-center"
          }
        >
          {label}
        </a>
      ))}
    </div>
  );
}
