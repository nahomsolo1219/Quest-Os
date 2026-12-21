ALTER TYPE "public"."menu_code" ADD VALUE 'H';--> statement-breakpoint
ALTER TYPE "public"."menu_code" ADD VALUE 'I';--> statement-breakpoint
ALTER TYPE "public"."menu_code" ADD VALUE 'J';--> statement-breakpoint
ALTER TYPE "public"."menu_code" ADD VALUE 'K';--> statement-breakpoint
ALTER TABLE "clients" DROP CONSTRAINT "clients_fasting_chk";--> statement-breakpoint
ALTER TABLE "clients" ADD CONSTRAINT "clients_fasting_chk" CHECK ("clients"."fasting" in ('none', 'no_fish', 'with_fish', 'gena_fish'));