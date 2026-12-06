CREATE TABLE "checkin_forms" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"client_id" uuid NOT NULL,
	"due_date" date NOT NULL,
	"token" text NOT NULL,
	"sent_at" timestamp with time zone DEFAULT now() NOT NULL,
	"reminded_at" timestamp with time zone,
	"submitted_at" timestamp with time zone,
	"answers" jsonb,
	"checkin_id" uuid,
	"reviewed_at" timestamp with time zone,
	"reviewed_by" uuid,
	"action_items" text,
	"is_demo" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "checkin_forms_token_unique" UNIQUE("token"),
	CONSTRAINT "checkin_forms_client_date_uq" UNIQUE("client_id","due_date")
);
--> statement-breakpoint
ALTER TABLE "checkin_forms" ADD CONSTRAINT "checkin_forms_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "checkin_forms" ADD CONSTRAINT "checkin_forms_checkin_id_checkins_id_fk" FOREIGN KEY ("checkin_id") REFERENCES "public"."checkins"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "checkin_forms" ADD CONSTRAINT "checkin_forms_reviewed_by_user_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "checkin_forms_open_idx" ON "checkin_forms" USING btree ("submitted_at","sent_at");