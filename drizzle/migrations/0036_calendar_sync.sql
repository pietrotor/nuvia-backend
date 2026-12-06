CREATE TYPE "public"."calendar_connection_status" AS ENUM('active', 'reauth_required', 'revoked');--> statement-breakpoint
CREATE TYPE "public"."calendar_provider" AS ENUM('google');--> statement-breakpoint
CREATE TABLE "appointment_calendar_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"appointment_id" uuid NOT NULL,
	"connection_id" uuid,
	"professional_id" uuid,
	"external_calendar_id" varchar(255),
	"external_event_id" varchar(255),
	"requested_version" integer DEFAULT 0 NOT NULL,
	"synced_version" integer DEFAULT 0 NOT NULL,
	"attempt_count" integer DEFAULT 0 NOT NULL,
	"next_attempt_at" timestamp with time zone NOT NULL,
	"lease_until" timestamp with time zone,
	"parked_at" timestamp with time zone,
	"last_error_code" varchar(64),
	"synced_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "calendar_connections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"professional_id" uuid NOT NULL,
	"provider" "calendar_provider" NOT NULL,
	"account_email" varchar(320) NOT NULL,
	"calendar_id" varchar(255) DEFAULT 'primary' NOT NULL,
	"sealed_credential" text NOT NULL,
	"credential_key_version" integer NOT NULL,
	"status" "calendar_connection_status" DEFAULT 'active' NOT NULL,
	"connected_by_user_id" uuid,
	"connected_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	"last_error_code" varchar(64),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
-- The composite FK below needs this unique index to exist first.
CREATE UNIQUE INDEX "calendar_connections_tenant_id_uq" ON "calendar_connections" USING btree ("tenant_id","id");--> statement-breakpoint
ALTER TABLE "appointment_calendar_events" ADD CONSTRAINT "appointment_calendar_events_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "appointment_calendar_events" ADD CONSTRAINT "appointment_calendar_events_appointment_id_appointments_id_fk" FOREIGN KEY ("appointment_id") REFERENCES "public"."appointments"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "appointment_calendar_events" ADD CONSTRAINT "appointment_calendar_events_professional_id_professionals_id_fk" FOREIGN KEY ("professional_id") REFERENCES "public"."professionals"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "appointment_calendar_events" ADD CONSTRAINT "appointment_calendar_events_connection_fk" FOREIGN KEY ("tenant_id","connection_id") REFERENCES "public"."calendar_connections"("tenant_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "calendar_connections" ADD CONSTRAINT "calendar_connections_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "calendar_connections" ADD CONSTRAINT "calendar_connections_professional_id_professionals_id_fk" FOREIGN KEY ("professional_id") REFERENCES "public"."professionals"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "calendar_connections" ADD CONSTRAINT "calendar_connections_connected_by_user_id_users_id_fk" FOREIGN KEY ("connected_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "appointment_calendar_events_tenant_id_uq" ON "appointment_calendar_events" USING btree ("tenant_id","id");--> statement-breakpoint
CREATE UNIQUE INDEX "appointment_calendar_events_appointment_uq" ON "appointment_calendar_events" USING btree ("tenant_id","appointment_id");--> statement-breakpoint
CREATE INDEX "appointment_calendar_events_pending_idx" ON "appointment_calendar_events" USING btree ("tenant_id","next_attempt_at") WHERE "appointment_calendar_events"."requested_version" > "appointment_calendar_events"."synced_version" and "appointment_calendar_events"."parked_at" is null;--> statement-breakpoint
CREATE INDEX "appointment_calendar_events_pending_unscoped_idx" ON "appointment_calendar_events" USING btree ("next_attempt_at") WHERE "appointment_calendar_events"."requested_version" > "appointment_calendar_events"."synced_version" and "appointment_calendar_events"."parked_at" is null;--> statement-breakpoint
CREATE INDEX "appointment_calendar_events_connection_idx" ON "appointment_calendar_events" USING btree ("tenant_id","connection_id");--> statement-breakpoint
CREATE UNIQUE INDEX "calendar_connections_professional_current_uq" ON "calendar_connections" USING btree ("tenant_id","professional_id") WHERE "calendar_connections"."status" <> 'revoked';--> statement-breakpoint
CREATE INDEX "calendar_connections_tenant_idx" ON "calendar_connections" USING btree ("tenant_id");