-- RLS activo y sin políticas en todas las tablas: los roles públicos de Supabase no ven ni tocan
-- nada. La app entra como dueña de las tablas y no lo nota. Los índices cubren las dos claves
-- foráneas que no tenían.
--
-- La agenda puede estar en uso: se toman todas las tablas de una y, si alguna está ocupada, la
-- migración se rinde al instante sin cambiar nada. Así nunca espera con tablas tomadas, que es lo
-- que podría demorar o cancelar la reserva de una clienta. Alcanza con correrla de nuevo.
LOCK TABLE "appointment_services", "appointments", "business_hours", "push_subscriptions", "rate_limits", "schedule_exceptions", "services", "sessions", "settings", "users" IN ACCESS EXCLUSIVE MODE NOWAIT;--> statement-breakpoint
-- El rol de los respaldos (existe solo en producción) tiene que seguir leyendo todo.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'respaldo') THEN
    ALTER ROLE respaldo BYPASSRLS;
  END IF;
END $$;--> statement-breakpoint
ALTER TABLE "appointment_services" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "appointments" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "business_hours" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "push_subscriptions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "rate_limits" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "schedule_exceptions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "services" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "sessions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "settings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "users" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE INDEX "appointment_services_service_id_idx" ON "appointment_services" USING btree ("service_id");--> statement-breakpoint
CREATE INDEX "push_subscriptions_user_id_idx" ON "push_subscriptions" USING btree ("user_id");