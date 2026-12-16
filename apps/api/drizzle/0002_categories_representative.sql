CREATE TYPE "public"."category" AS ENUM('politique', 'international', 'economie', 'societe', 'culture', 'sport', 'sciences-tech', 'sante', 'environnement', 'opinion', 'autre');--> statement-breakpoint
ALTER TABLE "articles" ADD COLUMN "category" "category" DEFAULT 'autre' NOT NULL;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "headline" text;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "representative_article_id" uuid;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_representative_article_id_articles_id_fk" FOREIGN KEY ("representative_article_id") REFERENCES "public"."articles"("id") ON DELETE set null ON UPDATE no action;