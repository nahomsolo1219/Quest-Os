ALTER TABLE "clients" ADD COLUMN "health_conditions" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "clients" ADD COLUMN "body_recomp" boolean DEFAULT false NOT NULL;