-- Novedades para las clientas: una tabla nueva, sin tocar los datos que ya hay. La versión
-- publicada no la conoce y sigue funcionando igual, antes y después.
--
-- La agenda puede estar en uso: las claves foráneas necesitan que nadie esté escribiendo en
-- `users` ni en `appointments`. Si alguien lo está haciendo, la migración se rinde al instante sin
-- cambiar nada, en vez de esperar y frenar una reserva. Alcanza con correrla de nuevo.
LOCK TABLE "appointments", "users" IN SHARE ROW EXCLUSIVE MODE NOWAIT;--> statement-breakpoint
CREATE TYPE "public"."notice_kind" AS ENUM('booked', 'moved', 'changed', 'cancelled', 'reminder', 'password_reset', 'password_changed');--> statement-breakpoint
CREATE TABLE "notices" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"kind" "notice_kind" NOT NULL,
	"appointment_id" uuid,
	"start_at" timestamp with time zone,
	"read_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "notices_appointment_consistent" CHECK (("notices"."kind" IN ('password_reset', 'password_changed')) = ("notices"."appointment_id" IS NULL) AND ("notices"."appointment_id" IS NULL) = ("notices"."start_at" IS NULL))
);
--> statement-breakpoint
ALTER TABLE "notices" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "notices" ADD CONSTRAINT "notices_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notices" ADD CONSTRAINT "notices_appointment_id_appointments_id_fk" FOREIGN KEY ("appointment_id") REFERENCES "public"."appointments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "notices_user_id_created_at_idx" ON "notices" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "notices_appointment_id_idx" ON "notices" USING btree ("appointment_id");--> statement-breakpoint
CREATE UNIQUE INDEX "notices_reminder_once" ON "notices" USING btree ("appointment_id","start_at") WHERE "notices"."kind" = 'reminder';