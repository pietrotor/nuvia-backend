ALTER TABLE "business_configs" ADD COLUMN "business_description" text;--> statement-breakpoint
ALTER TABLE "professionals" ADD COLUMN "specialty" varchar(255);--> statement-breakpoint
ALTER TABLE "professionals" ADD COLUMN "bio" text;--> statement-breakpoint
ALTER TABLE "services" ADD COLUMN "includes" text;--> statement-breakpoint
ALTER TABLE "services" ADD COLUMN "excludes" text;--> statement-breakpoint
ALTER TABLE "services" ADD COLUMN "preparation" text;