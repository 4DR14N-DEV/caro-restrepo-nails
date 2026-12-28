-- RLS activo y sin políticas en todas las tablas: los roles públicos de Supabase no ven ni tocan
-- nada. La app entra como dueña de las tablas y no lo nota. Los índices cubren las dos claves
-- foráneas que no tenían.
--
-- La agenda puede estar en uso: si una tabla está ocupada, la migración se rinde sin cambiar
-- nada en vez de hacer esperar a las clientas. Alcanza con correrla de nuevo. El tope es menor
-- que el segundo que tarda Postgres en detectar un interbloqueo, para no cancelarle nada a nadie.
SET LOCAL lock_timeout = '800ms';--> statement-breakpoint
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