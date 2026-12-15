-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "users_origin_display" AS ENUM ('country', 'section', 'both');

-- CreateEnum
CREATE TYPE "email_template_key" AS ENUM ('notify-new-question', 'notify-new-answer', 'notify-application-approved', 'notify-application-rejected', 'notify-voting-open', 'notify-new-communication', 'notify-upcoming-deadline', 'notify-guest-voting-code');

-- CreateEnum
CREATE TYPE "category_color" AS ENUM ('ESNcyan', 'ESNdarkBlue', 'ESNorange', 'ESNpink', 'ESNgreen', 'medium', 'light', 'dark', 'white');

-- CreateEnum
CREATE TYPE "media_kind" AS ENUM ('IMAGE', 'PUBLIC_ATTACHMENT', 'PRIVATE_ATTACHMENT');

-- CreateEnum
CREATE TYPE "topic_type" AS ENUM ('STANDARD', 'LIVE');

-- CreateEnum
CREATE TYPE "subject_type" AS ENUM ('USER', 'SECTION', 'COUNTRY');

-- CreateEnum
CREATE TYPE "live_message_type" AS ENUM ('QUESTION', 'APPRECIATION');

-- CreateEnum
CREATE TYPE "draft_type" AS ENUM ('QUESTION', 'ANSWER');

-- CreateEnum
CREATE TYPE "application_status" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "voting_session_type" AS ENUM ('FORM_PUBLIC', 'FORM_SECRET', 'IMMEDIATE', 'ROLL_CALL');

-- CreateEnum
CREATE TYPE "majority_type" AS ENUM ('RELATIVE', 'SIMPLE', 'TWO_THIRDS');

-- CreateEnum
CREATE TYPE "statistic_entity_type" AS ENUM ('TOPICS', 'COMMUNICATIONS', 'DEADLINES', 'USEFUL_LINKS', 'OPPORTUNITIES');

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "first_name" TEXT NOT NULL,
    "last_name" TEXT NOT NULL,
    "roles" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "section_code" TEXT NOT NULL DEFAULT '',
    "section" TEXT NOT NULL DEFAULT '',
    "country" TEXT NOT NULL DEFAULT '',
    "avatar_url" TEXT,
    "is_admin" BOOLEAN NOT NULL DEFAULT false,
    "is_dashboard_manager" BOOLEAN NOT NULL DEFAULT false,
    "is_opportunities_manager" BOOLEAN NOT NULL DEFAULT false,
    "is_banned" BOOLEAN NOT NULL DEFAULT false,
    "banned_at" TIMESTAMPTZ(3),
    "email_notifications_enabled" BOOLEAN NOT NULL DEFAULT true,
    "preferred_locale" TEXT,
    "last_login_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "ip_address" TEXT,
    "user_agent" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_seen_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app_configurations" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "app_title" TEXT NOT NULL DEFAULT 'Assembly app',
    "app_subtitle" TEXT NOT NULL DEFAULT '',
    "support_email" TEXT NOT NULL DEFAULT '',
    "app_logo_media_id" TEXT,
    "app_logo_dark_media_id" TEXT,
    "timezone" TEXT NOT NULL DEFAULT 'Europe/Brussels',
    "users_origin_display" "users_origin_display" NOT NULL DEFAULT 'section',
    "hide_qa_topics" BOOLEAN NOT NULL DEFAULT false,
    "hide_opportunities" BOOLEAN NOT NULL DEFAULT false,
    "hide_voting" BOOLEAN NOT NULL DEFAULT false,
    "hide_badges" BOOLEAN NOT NULL DEFAULT false,
    "enabled_languages" TEXT[] DEFAULT ARRAY['en']::TEXT[],
    "default_language" TEXT NOT NULL DEFAULT 'en',
    "voting_entity_label" TEXT NOT NULL DEFAULT 'Section',
    "allowed_countries" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "allowed_sections" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "role_mapping" JSONB NOT NULL,
    "voting_rules" JSONB NOT NULL,
    "privacy_policy_url" TEXT NOT NULL DEFAULT '',
    "legal_entity_name" TEXT NOT NULL DEFAULT '',
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "app_configurations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "email_templates" (
    "id" TEXT NOT NULL,
    "key" "email_template_key" NOT NULL,
    "locale" TEXT NOT NULL DEFAULT 'en',
    "subject" TEXT NOT NULL,
    "body_mjml" TEXT NOT NULL,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "updated_by_user_id" TEXT,

    CONSTRAINT "email_templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "categories" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "color" "category_color" NOT NULL,
    "archived_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ga_events" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "archived_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "ga_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "media_files" (
    "id" TEXT NOT NULL,
    "kind" "media_kind" NOT NULL,
    "original_name" TEXT NOT NULL,
    "mime_type" TEXT NOT NULL,
    "extension" TEXT NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "storage_key" TEXT NOT NULL,
    "thumbnail_key" TEXT,
    "owner_user_id" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "media_files_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "topics" (
    "id" TEXT NOT NULL,
    "type" "topic_type" NOT NULL DEFAULT 'STANDARD',
    "name" TEXT NOT NULL,
    "content" TEXT NOT NULL DEFAULT '',
    "category_id" TEXT NOT NULL,
    "event_id" TEXT NOT NULL,
    "published_since" TIMESTAMPTZ(3),
    "will_close_at" TIMESTAMPTZ(3),
    "closed_at" TIMESTAMPTZ(3),
    "archived_at" TIMESTAMPTZ(3),
    "roles_able_to_interact" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "accept_answers_until" TIMESTAMPTZ(3),
    "must_be_signed" BOOLEAN NOT NULL DEFAULT true,
    "appreciations" BOOLEAN NOT NULL DEFAULT false,
    "should_be_live_at" TIMESTAMPTZ(3),
    "search_vector" tsvector GENERATED ALWAYS AS (
        setweight(to_tsvector('simple'::regconfig, coalesce("name", '')), 'A') ||
        setweight(to_tsvector('simple'::regconfig, coalesce("content", '')), 'B')
    ) STORED,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "topics_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "topic_subjects" (
    "id" TEXT NOT NULL,
    "topic_id" TEXT NOT NULL,
    "type" "subject_type" NOT NULL,
    "external_id" TEXT NOT NULL,
    "user_id" TEXT,
    "name" TEXT NOT NULL,
    "avatar_url" TEXT,
    "section" TEXT,
    "country" TEXT,
    "email" TEXT,
    "sort_order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "topic_subjects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "topic_attachments" (
    "topic_id" TEXT NOT NULL,
    "media_file_id" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "topic_attachments_pkey" PRIMARY KEY ("topic_id","media_file_id")
);

-- CreateTable
CREATE TABLE "related_topics" (
    "topic_a_id" TEXT NOT NULL,
    "topic_b_id" TEXT NOT NULL,

    CONSTRAINT "related_topics_pkey" PRIMARY KEY ("topic_a_id","topic_b_id")
);

-- CreateTable
CREATE TABLE "questions" (
    "id" TEXT NOT NULL,
    "topic_id" TEXT NOT NULL,
    "author_user_id" TEXT NOT NULL,
    "summary" VARCHAR(100) NOT NULL,
    "text" TEXT NOT NULL,
    "search_vector" tsvector GENERATED ALWAYS AS (
        setweight(to_tsvector('simple'::regconfig, coalesce("summary", '')), 'A') ||
        setweight(to_tsvector('simple'::regconfig, coalesce("text", '')), 'B')
    ) STORED,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "questions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "question_upvotes" (
    "question_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "question_upvotes_pkey" PRIMARY KEY ("question_id","user_id")
);

-- CreateTable
CREATE TABLE "answers" (
    "id" TEXT NOT NULL,
    "question_id" TEXT NOT NULL,
    "author_user_id" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "answers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "answer_claps" (
    "answer_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "answer_claps_pkey" PRIMARY KEY ("answer_id","user_id")
);

-- CreateTable
CREATE TABLE "live_messages" (
    "id" TEXT NOT NULL,
    "topic_id" TEXT NOT NULL,
    "type" "live_message_type" NOT NULL,
    "summary" VARCHAR(100),
    "text" TEXT NOT NULL DEFAULT '',
    "is_anonymous" BOOLEAN NOT NULL DEFAULT false,
    "author_user_id" TEXT NOT NULL,
    "completed_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "live_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "live_message_upvotes" (
    "message_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "live_message_upvotes_pkey" PRIMARY KEY ("message_id","user_id")
);

-- CreateTable
CREATE TABLE "user_drafts" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "type" "draft_type" NOT NULL,
    "ref_id" TEXT NOT NULL,
    "summary" VARCHAR(100),
    "text" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "user_drafts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "opportunities" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "content" TEXT NOT NULL DEFAULT '',
    "published_since" TIMESTAMPTZ(3),
    "will_close_at" TIMESTAMPTZ(3),
    "closed_at" TIMESTAMPTZ(3),
    "archived_at" TIMESTAMPTZ(3),
    "year_of_creation" INTEGER NOT NULL,
    "contact_email" TEXT,
    "expected_attachments" JSONB NOT NULL DEFAULT '[]',
    "search_vector" tsvector GENERATED ALWAYS AS (
        setweight(to_tsvector('simple'::regconfig, coalesce("name", '')), 'A') ||
        setweight(to_tsvector('simple'::regconfig, coalesce("content", '')), 'B')
    ) STORED,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "opportunities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "opportunity_attachments" (
    "opportunity_id" TEXT NOT NULL,
    "media_file_id" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "opportunity_attachments_pkey" PRIMARY KEY ("opportunity_id","media_file_id")
);

-- CreateTable
CREATE TABLE "opportunity_managers" (
    "opportunity_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,

    CONSTRAINT "opportunity_managers_pkey" PRIMARY KEY ("opportunity_id","user_id")
);

-- CreateTable
CREATE TABLE "applications" (
    "id" TEXT NOT NULL,
    "opportunity_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "motivation" TEXT NOT NULL,
    "status" "application_status" NOT NULL DEFAULT 'PENDING',
    "approved_at" TIMESTAMPTZ(3),
    "rejected_at" TIMESTAMPTZ(3),
    "review_message" TEXT,
    "reviewed_by_user_id" TEXT,
    "promoted_topic_id" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "applications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "application_attachments" (
    "id" TEXT NOT NULL,
    "application_id" TEXT NOT NULL,
    "expected_attachment_name" TEXT NOT NULL,
    "media_file_id" TEXT NOT NULL,

    CONSTRAINT "application_attachments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "voting_sessions" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "type" "voting_session_type" NOT NULL,
    "is_weighted" BOOLEAN NOT NULL DEFAULT false,
    "event_id" TEXT,
    "published_since" TIMESTAMPTZ(3),
    "starts_at" TIMESTAMPTZ(3),
    "ends_at" TIMESTAMPTZ(3),
    "timezone" TEXT,
    "results_published" BOOLEAN NOT NULL DEFAULT false,
    "published_at" TIMESTAMPTZ(3),
    "archived_at" TIMESTAMPTZ(3),
    "majority_rules_override" JSONB,
    "roll_call_qr_secret" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "voting_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "voting_scrutineers" (
    "session_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,

    CONSTRAINT "voting_scrutineers_pkey" PRIMARY KEY ("session_id","user_id")
);

-- CreateTable
CREATE TABLE "voting_ballots" (
    "id" TEXT NOT NULL,
    "session_id" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "majority_type" "majority_type" NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "voting_ballots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "voting_options" (
    "id" TEXT NOT NULL,
    "ballot_id" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "is_abstain" BOOLEAN NOT NULL DEFAULT false,
    "sort_order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "voting_options_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "voting_tickets" (
    "id" TEXT NOT NULL,
    "session_id" TEXT NOT NULL,
    "voter_identifier" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "weight" INTEGER NOT NULL DEFAULT 1,
    "holder_user_id" TEXT,
    "holder_email" TEXT,
    "is_guest" BOOLEAN NOT NULL DEFAULT false,
    "guest_code_hash" TEXT,
    "signed_in_at" TIMESTAMPTZ(3),
    "voted_at" TIMESTAMPTZ(3),
    "idempotency_key" TEXT,
    "present_at" TIMESTAMPTZ(3),
    "ip_address" TEXT,
    "user_agent" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "voting_tickets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ticket_holder_changes" (
    "id" TEXT NOT NULL,
    "ticket_id" TEXT NOT NULL,
    "previous_holder_user_id" TEXT,
    "new_holder_user_id" TEXT,
    "changed_by_user_id" TEXT NOT NULL,
    "reason" TEXT,
    "changed_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ticket_holder_changes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "voting_results" (
    "session_id" TEXT NOT NULL,
    "ballot_id" TEXT NOT NULL,
    "option_id" TEXT NOT NULL,
    "total_weight" BIGINT NOT NULL DEFAULT 0,

    CONSTRAINT "voting_results_pkey" PRIMARY KEY ("ballot_id","option_id")
);

-- CreateTable
CREATE TABLE "voting_public_choices" (
    "id" TEXT NOT NULL,
    "session_id" TEXT NOT NULL,
    "ballot_id" TEXT NOT NULL,
    "option_id" TEXT NOT NULL,
    "ticket_id" TEXT NOT NULL,
    "voter_label_snapshot" TEXT NOT NULL,

    CONSTRAINT "voting_public_choices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "communications" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "brief" TEXT NOT NULL DEFAULT '',
    "content" TEXT NOT NULL,
    "date" TIMESTAMPTZ(3) NOT NULL,
    "image_media_id" TEXT,
    "event_id" TEXT,
    "notify_scheduled_at" TIMESTAMPTZ(3),
    "notified_at" TIMESTAMPTZ(3),
    "archived_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "communications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "deadlines" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "at" TIMESTAMPTZ(3) NOT NULL,
    "event_id" TEXT,
    "target" TEXT,
    "action" TEXT,
    "action_color" TEXT,
    "notify_scheduled_at" TIMESTAMPTZ(3),
    "notified_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "deadlines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "useful_links" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "event_id" TEXT,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "useful_links_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "badges" (
    "id" TEXT NOT NULL,
    "is_built_in" BOOLEAN NOT NULL DEFAULT false,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "image_url" TEXT NOT NULL DEFAULT '',
    "image_media_id" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "badges_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_badges" (
    "user_id" TEXT NOT NULL,
    "badge_id" TEXT NOT NULL,
    "earned_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "first_seen_at" TIMESTAMPTZ(3),

    CONSTRAINT "user_badges_pkey" PRIMARY KEY ("user_id","badge_id")
);

-- CreateTable
CREATE TABLE "statistic_entries" (
    "entity_type" "statistic_entity_type" NOT NULL,
    "entity_id" TEXT NOT NULL DEFAULT '',
    "hour_bucket" VARCHAR(13) NOT NULL,
    "user_hash" VARCHAR(64) NOT NULL,
    "country" TEXT NOT NULL DEFAULT '',
    "section" TEXT NOT NULL DEFAULT '',
    "expires_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "statistic_entries_pkey" PRIMARY KEY ("entity_type","entity_id","hour_bucket","user_hash")
);

-- CreateIndex
CREATE INDEX "sessions_user_id_idx" ON "sessions"("user_id");

-- CreateIndex
CREATE INDEX "sessions_expires_at_idx" ON "sessions"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "email_templates_key_locale_key" ON "email_templates"("key", "locale");

-- CreateIndex
CREATE INDEX "categories_archived_at_name_idx" ON "categories"("archived_at", "name");

-- CreateIndex
CREATE INDEX "ga_events_archived_at_name_idx" ON "ga_events"("archived_at", "name");

-- CreateIndex
CREATE UNIQUE INDEX "media_files_storage_key_key" ON "media_files"("storage_key");

-- CreateIndex
CREATE INDEX "media_files_kind_idx" ON "media_files"("kind");

-- CreateIndex
CREATE INDEX "media_files_owner_user_id_idx" ON "media_files"("owner_user_id");

-- CreateIndex
CREATE INDEX "topics_type_archived_at_idx" ON "topics"("type", "archived_at");

-- CreateIndex
CREATE INDEX "topics_category_id_idx" ON "topics"("category_id");

-- CreateIndex
CREATE INDEX "topics_event_id_idx" ON "topics"("event_id");

-- CreateIndex
CREATE INDEX "topic_subjects_topic_id_idx" ON "topic_subjects"("topic_id");

-- CreateIndex
CREATE INDEX "topic_subjects_user_id_idx" ON "topic_subjects"("user_id");

-- CreateIndex
CREATE INDEX "related_topics_topic_b_id_idx" ON "related_topics"("topic_b_id");

-- CreateIndex
CREATE INDEX "questions_topic_id_updated_at_idx" ON "questions"("topic_id", "updated_at" DESC);

-- CreateIndex
CREATE INDEX "questions_author_user_id_idx" ON "questions"("author_user_id");

-- CreateIndex
CREATE INDEX "question_upvotes_user_id_idx" ON "question_upvotes"("user_id");

-- CreateIndex
CREATE INDEX "answers_question_id_created_at_idx" ON "answers"("question_id", "created_at" ASC);

-- CreateIndex
CREATE INDEX "answers_author_user_id_idx" ON "answers"("author_user_id");

-- CreateIndex
CREATE INDEX "answer_claps_user_id_idx" ON "answer_claps"("user_id");

-- CreateIndex
CREATE INDEX "live_messages_topic_id_created_at_idx" ON "live_messages"("topic_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "live_messages_author_user_id_idx" ON "live_messages"("author_user_id");

-- CreateIndex
CREATE INDEX "live_message_upvotes_user_id_idx" ON "live_message_upvotes"("user_id");

-- CreateIndex
CREATE INDEX "user_drafts_user_id_type_ref_id_idx" ON "user_drafts"("user_id", "type", "ref_id");

-- CreateIndex
CREATE INDEX "user_drafts_expires_at_idx" ON "user_drafts"("expires_at");

-- CreateIndex
CREATE INDEX "opportunities_archived_at_year_of_creation_idx" ON "opportunities"("archived_at", "year_of_creation");

-- CreateIndex
CREATE INDEX "opportunity_managers_user_id_idx" ON "opportunity_managers"("user_id");

-- CreateIndex
CREATE INDEX "applications_user_id_idx" ON "applications"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "applications_opportunity_id_user_id_key" ON "applications"("opportunity_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "application_attachments_application_id_expected_attachment__key" ON "application_attachments"("application_id", "expected_attachment_name");

-- CreateIndex
CREATE INDEX "voting_sessions_archived_at_event_id_idx" ON "voting_sessions"("archived_at", "event_id");

-- CreateIndex
CREATE INDEX "voting_sessions_starts_at_ends_at_idx" ON "voting_sessions"("starts_at", "ends_at");

-- CreateIndex
CREATE INDEX "voting_scrutineers_user_id_idx" ON "voting_scrutineers"("user_id");

-- CreateIndex
CREATE INDEX "voting_ballots_session_id_sort_order_idx" ON "voting_ballots"("session_id", "sort_order");

-- CreateIndex
CREATE INDEX "voting_options_ballot_id_sort_order_idx" ON "voting_options"("ballot_id", "sort_order");

-- CreateIndex
CREATE INDEX "voting_tickets_holder_user_id_session_id_idx" ON "voting_tickets"("holder_user_id", "session_id");

-- CreateIndex
CREATE INDEX "voting_tickets_guest_code_hash_idx" ON "voting_tickets"("guest_code_hash");

-- CreateIndex
CREATE UNIQUE INDEX "voting_tickets_session_id_voter_identifier_key" ON "voting_tickets"("session_id", "voter_identifier");

-- CreateIndex
CREATE UNIQUE INDEX "voting_tickets_session_id_idempotency_key_key" ON "voting_tickets"("session_id", "idempotency_key");

-- CreateIndex
CREATE INDEX "ticket_holder_changes_ticket_id_changed_at_idx" ON "ticket_holder_changes"("ticket_id", "changed_at");

-- CreateIndex
CREATE INDEX "voting_results_session_id_idx" ON "voting_results"("session_id");

-- CreateIndex
CREATE INDEX "voting_public_choices_session_id_ballot_id_idx" ON "voting_public_choices"("session_id", "ballot_id");

-- CreateIndex
CREATE UNIQUE INDEX "voting_public_choices_ballot_id_ticket_id_key" ON "voting_public_choices"("ballot_id", "ticket_id");

-- CreateIndex
CREATE INDEX "communications_archived_at_date_idx" ON "communications"("archived_at", "date" DESC);

-- CreateIndex
CREATE INDEX "deadlines_at_idx" ON "deadlines"("at" ASC);

-- CreateIndex
CREATE INDEX "useful_links_sort_order_idx" ON "useful_links"("sort_order" ASC);

-- CreateIndex
CREATE INDEX "user_badges_user_id_idx" ON "user_badges"("user_id");

-- CreateIndex
CREATE INDEX "statistic_entries_entity_type_entity_id_hour_bucket_idx" ON "statistic_entries"("entity_type", "entity_id", "hour_bucket");

-- CreateIndex
CREATE INDEX "statistic_entries_expires_at_idx" ON "statistic_entries"("expires_at");

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app_configurations" ADD CONSTRAINT "app_configurations_app_logo_media_id_fkey" FOREIGN KEY ("app_logo_media_id") REFERENCES "media_files"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app_configurations" ADD CONSTRAINT "app_configurations_app_logo_dark_media_id_fkey" FOREIGN KEY ("app_logo_dark_media_id") REFERENCES "media_files"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_templates" ADD CONSTRAINT "email_templates_updated_by_user_id_fkey" FOREIGN KEY ("updated_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "media_files" ADD CONSTRAINT "media_files_owner_user_id_fkey" FOREIGN KEY ("owner_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "topics" ADD CONSTRAINT "topics_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "topics" ADD CONSTRAINT "topics_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "ga_events"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "topic_subjects" ADD CONSTRAINT "topic_subjects_topic_id_fkey" FOREIGN KEY ("topic_id") REFERENCES "topics"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "topic_subjects" ADD CONSTRAINT "topic_subjects_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "topic_attachments" ADD CONSTRAINT "topic_attachments_topic_id_fkey" FOREIGN KEY ("topic_id") REFERENCES "topics"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "topic_attachments" ADD CONSTRAINT "topic_attachments_media_file_id_fkey" FOREIGN KEY ("media_file_id") REFERENCES "media_files"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "related_topics" ADD CONSTRAINT "related_topics_topic_a_id_fkey" FOREIGN KEY ("topic_a_id") REFERENCES "topics"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "related_topics" ADD CONSTRAINT "related_topics_topic_b_id_fkey" FOREIGN KEY ("topic_b_id") REFERENCES "topics"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "questions" ADD CONSTRAINT "questions_topic_id_fkey" FOREIGN KEY ("topic_id") REFERENCES "topics"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "questions" ADD CONSTRAINT "questions_author_user_id_fkey" FOREIGN KEY ("author_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "question_upvotes" ADD CONSTRAINT "question_upvotes_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "question_upvotes" ADD CONSTRAINT "question_upvotes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "answers" ADD CONSTRAINT "answers_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "answers" ADD CONSTRAINT "answers_author_user_id_fkey" FOREIGN KEY ("author_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "answer_claps" ADD CONSTRAINT "answer_claps_answer_id_fkey" FOREIGN KEY ("answer_id") REFERENCES "answers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "answer_claps" ADD CONSTRAINT "answer_claps_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "live_messages" ADD CONSTRAINT "live_messages_topic_id_fkey" FOREIGN KEY ("topic_id") REFERENCES "topics"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "live_messages" ADD CONSTRAINT "live_messages_author_user_id_fkey" FOREIGN KEY ("author_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "live_message_upvotes" ADD CONSTRAINT "live_message_upvotes_message_id_fkey" FOREIGN KEY ("message_id") REFERENCES "live_messages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "live_message_upvotes" ADD CONSTRAINT "live_message_upvotes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_drafts" ADD CONSTRAINT "user_drafts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "opportunity_attachments" ADD CONSTRAINT "opportunity_attachments_opportunity_id_fkey" FOREIGN KEY ("opportunity_id") REFERENCES "opportunities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "opportunity_attachments" ADD CONSTRAINT "opportunity_attachments_media_file_id_fkey" FOREIGN KEY ("media_file_id") REFERENCES "media_files"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "opportunity_managers" ADD CONSTRAINT "opportunity_managers_opportunity_id_fkey" FOREIGN KEY ("opportunity_id") REFERENCES "opportunities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "opportunity_managers" ADD CONSTRAINT "opportunity_managers_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "applications" ADD CONSTRAINT "applications_opportunity_id_fkey" FOREIGN KEY ("opportunity_id") REFERENCES "opportunities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "applications" ADD CONSTRAINT "applications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "applications" ADD CONSTRAINT "applications_reviewed_by_user_id_fkey" FOREIGN KEY ("reviewed_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "applications" ADD CONSTRAINT "applications_promoted_topic_id_fkey" FOREIGN KEY ("promoted_topic_id") REFERENCES "topics"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "application_attachments" ADD CONSTRAINT "application_attachments_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "applications"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "application_attachments" ADD CONSTRAINT "application_attachments_media_file_id_fkey" FOREIGN KEY ("media_file_id") REFERENCES "media_files"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "voting_sessions" ADD CONSTRAINT "voting_sessions_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "ga_events"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "voting_scrutineers" ADD CONSTRAINT "voting_scrutineers_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "voting_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "voting_scrutineers" ADD CONSTRAINT "voting_scrutineers_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "voting_ballots" ADD CONSTRAINT "voting_ballots_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "voting_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "voting_options" ADD CONSTRAINT "voting_options_ballot_id_fkey" FOREIGN KEY ("ballot_id") REFERENCES "voting_ballots"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "voting_tickets" ADD CONSTRAINT "voting_tickets_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "voting_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "voting_tickets" ADD CONSTRAINT "voting_tickets_holder_user_id_fkey" FOREIGN KEY ("holder_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket_holder_changes" ADD CONSTRAINT "ticket_holder_changes_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "voting_tickets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket_holder_changes" ADD CONSTRAINT "ticket_holder_changes_previous_holder_user_id_fkey" FOREIGN KEY ("previous_holder_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket_holder_changes" ADD CONSTRAINT "ticket_holder_changes_new_holder_user_id_fkey" FOREIGN KEY ("new_holder_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket_holder_changes" ADD CONSTRAINT "ticket_holder_changes_changed_by_user_id_fkey" FOREIGN KEY ("changed_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "voting_results" ADD CONSTRAINT "voting_results_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "voting_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "voting_results" ADD CONSTRAINT "voting_results_ballot_id_fkey" FOREIGN KEY ("ballot_id") REFERENCES "voting_ballots"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "voting_results" ADD CONSTRAINT "voting_results_option_id_fkey" FOREIGN KEY ("option_id") REFERENCES "voting_options"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "voting_public_choices" ADD CONSTRAINT "voting_public_choices_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "voting_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "voting_public_choices" ADD CONSTRAINT "voting_public_choices_ballot_id_fkey" FOREIGN KEY ("ballot_id") REFERENCES "voting_ballots"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "voting_public_choices" ADD CONSTRAINT "voting_public_choices_option_id_fkey" FOREIGN KEY ("option_id") REFERENCES "voting_options"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "voting_public_choices" ADD CONSTRAINT "voting_public_choices_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "voting_tickets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "communications" ADD CONSTRAINT "communications_image_media_id_fkey" FOREIGN KEY ("image_media_id") REFERENCES "media_files"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "communications" ADD CONSTRAINT "communications_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "ga_events"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deadlines" ADD CONSTRAINT "deadlines_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "ga_events"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "useful_links" ADD CONSTRAINT "useful_links_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "ga_events"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "badges" ADD CONSTRAINT "badges_image_media_id_fkey" FOREIGN KEY ("image_media_id") REFERENCES "media_files"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_badges" ADD CONSTRAINT "user_badges_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_badges" ADD CONSTRAINT "user_badges_badge_id_fkey" FOREIGN KEY ("badge_id") REFERENCES "badges"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- =============================================================================
-- Custom PostgreSQL 18 Constraints, Expression Indexes, Partial & GIN Indexes
-- =============================================================================

-- Singleton configuration guard
ALTER TABLE "app_configurations"
    ADD CONSTRAINT "app_configurations_singleton_check" CHECK ("id" = 1);

-- Undirected canonical related-topic edge guard
ALTER TABLE "related_topics"
    ADD CONSTRAINT "related_topics_order_check" CHECK ("topic_a_id" < "topic_b_id");

-- Positive bounded integer voting ticket weights
ALTER TABLE "voting_tickets"
    ADD CONSTRAINT "voting_tickets_weight_check" CHECK ("weight" >= 1 AND "weight" <= 999999);

-- Non-negative aggregated vote weights
ALTER TABLE "voting_results"
    ADD CONSTRAINT "voting_results_total_weight_nonneg_check" CHECK ("total_weight" >= 0);

-- Case-insensitive email lookup for voter-holder auto-matching on login
CREATE INDEX "users_email_lower_idx" ON "users" (LOWER("email"));

-- Case-insensitive unique voter seat labels per voting session
CREATE UNIQUE INDEX "voting_tickets_session_id_label_lower_key"
    ON "voting_tickets" ("session_id", LOWER("label"));

-- Partial indexes for 1-minute auto-close sweep
CREATE INDEX "topics_will_close_at_open_idx"
    ON "topics" ("will_close_at")
    WHERE "closed_at" IS NULL AND "will_close_at" IS NOT NULL;

CREATE INDEX "opportunities_will_close_at_open_idx"
    ON "opportunities" ("will_close_at")
    WHERE "closed_at" IS NULL AND "will_close_at" IS NOT NULL;

-- GIN full-text search indexes
CREATE INDEX "topics_search_vector_gin_idx" ON "topics" USING GIN ("search_vector");
CREATE INDEX "questions_search_vector_gin_idx" ON "questions" USING GIN ("search_vector");
CREATE INDEX "opportunities_search_vector_gin_idx" ON "opportunities" USING GIN ("search_vector");


