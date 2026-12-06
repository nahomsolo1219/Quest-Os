ALTER TYPE "public"."menu_code" ADD VALUE 'F';--> statement-breakpoint
ALTER TABLE "clients" ADD COLUMN "fasting" text DEFAULT 'none' NOT NULL;--> statement-breakpoint
ALTER TABLE "clients" ADD CONSTRAINT "clients_fasting_chk" CHECK ("clients"."fasting" in ('none', 'no_fish', 'with_fish'));