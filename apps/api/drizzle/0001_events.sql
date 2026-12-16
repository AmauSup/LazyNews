CREATE TYPE "public"."summary_status" AS ENUM('pending', 'ready', 'failed');--> statement-breakpoint
CREATE TABLE "events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"title" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_published_at" timestamp with time zone NOT NULL,
	"summary_status" "summary_status" DEFAULT 'pending' NOT NULL,
	"summary_text" text,
	"summary_generated_at" timestamp with time zone,
	"summary_failure_reason" text,
	"summary_attempts" integer DEFAULT 0 NOT NULL,
	"summarized_article_count" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "events_summary_ready_check" CHECK ("events"."summary_status" <> 'ready' OR ("events"."summary_text" IS NOT NULL AND "events"."summary_generated_at" IS NOT NULL)),
	CONSTRAINT "events_summary_failed_check" CHECK ("events"."summary_status" <> 'failed' OR ("events"."summary_failure_reason" IS NOT NULL AND "events"."summary_attempts" > 0))
);
--> statement-breakpoint
ALTER TABLE "articles" ADD COLUMN "event_id" uuid;--> statement-breakpoint
CREATE INDEX "events_last_published_at_idx" ON "events" USING btree ("last_published_at" DESC NULLS LAST);--> statement-breakpoint
ALTER TABLE "articles" ADD CONSTRAINT "articles_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "articles_event_id_idx" ON "articles" USING btree ("event_id");