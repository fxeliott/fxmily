-- CreateEnum
CREATE TYPE "LearningUnitKind" AS ENUM ('video', 'carte', 'auto_evaluation', 'question_libre', 'test_de_notion', 'compte_rendu');

-- CreateEnum
CREATE TYPE "UnlockSource" AS ENUM ('premiere_visite', 'module_precedent_franchi', 'video_lue_ou_declaree', 'interaction_de_carte_soumise', 'auto_evaluation_deposee', 'question_libre_deposee', 'test_tente', 'compte_rendu_depose');

-- CreateEnum
CREATE TYPE "LearningEventKind" AS ENUM ('unite_deverrouillee', 'unite_completee', 'video_declaree_vue', 'auto_evaluation', 'rappel', 'preference_modifiee');

-- AlterTable
ALTER TABLE "training_trades" ADD COLUMN     "ex_ante_id" TEXT;

-- AlterTable
ALTER TABLE "training_annotations" ADD COLUMN     "grille" JSONB;

-- CreateTable
CREATE TABLE "learning_unit_states" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "unit_key" VARCHAR(64) NOT NULL,
    "unit_kind" "LearningUnitKind" NOT NULL,
    "content_version" VARCHAR(64),
    "last_position_sec" INTEGER NOT NULL DEFAULT 0,
    "watched_sec" INTEGER NOT NULL DEFAULT 0,
    "duration_sec" INTEGER,
    "unlocked_at" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),
    "source" "UnlockSource",
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "learning_unit_states_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "learning_events" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "event_key" VARCHAR(64) NOT NULL,
    "kind" "LearningEventKind" NOT NULL,
    "unit_key" VARCHAR(64),
    "objectif_id" VARCHAR(96),
    "payload" JSONB NOT NULL DEFAULT '{}',
    "content_hash" VARCHAR(64),
    "occurred_at" TIMESTAMP(3) NOT NULL,
    "recorded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "learning_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "learning_quiz_attempts" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "attempt_key" VARCHAR(64) NOT NULL,
    "notion_id" VARCHAR(128) NOT NULL,
    "item_id" VARCHAR(128) NOT NULL,
    "reussie" BOOLEAN NOT NULL,
    "binaire" BOOLEAN NOT NULL,
    "contexte_neuf" BOOLEAN NOT NULL,
    "series_id" VARCHAR(64) NOT NULL,
    "ordre" INTEGER NOT NULL,
    "presented_at" TIMESTAMP(3),
    "answered_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "content_hash" VARCHAR(64),

    CONSTRAINT "learning_quiz_attempts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "formation_free_answers" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "question_key" VARCHAR(96) NOT NULL,
    "moment" VARCHAR(16) NOT NULL,
    "question_text" TEXT NOT NULL,
    "answer_text" TEXT NOT NULL,
    "ai_response" JSONB,
    "ai_responded_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "formation_free_answers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "formation_deliveries" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "packet_id" VARCHAR(64) NOT NULL,
    "event" VARCHAR(32) NOT NULL,
    "source" VARCHAR(16) NOT NULL DEFAULT 'pedagogie',
    "packet" JSONB NOT NULL,
    "rendered_text" TEXT NOT NULL,
    "delivered_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "seen_at" TIMESTAMP(3),
    "helpful" BOOLEAN,

    CONSTRAINT "formation_deliveries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "formation_preferences" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "register" VARCHAR(16),
    "adaptation_refused" BOOLEAN NOT NULL DEFAULT false,
    "show_all" BOOLEAN NOT NULL DEFAULT false,
    "not_me_anymore_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "formation_preferences_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "training_ex_antes" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "ex_ante_key" VARCHAR(64) NOT NULL,
    "exercise_ref" VARCHAR(96),
    "instrument_version" VARCHAR(64) NOT NULL,
    "rubrics" JSONB NOT NULL,
    "sealed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "training_ex_antes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "formation_contenus" (
    "id" TEXT NOT NULL,
    "family" VARCHAR(32) NOT NULL,
    "content_key" VARCHAR(160) NOT NULL,
    "module_id" VARCHAR(40),
    "body" JSONB NOT NULL,
    "hash" VARCHAR(64) NOT NULL,
    "kb_version" VARCHAR(40) NOT NULL,
    "loaded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "retired_at" TIMESTAMP(3),

    CONSTRAINT "formation_contenus_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notion_refs" (
    "id" TEXT NOT NULL,
    "notion_id" VARCHAR(128) NOT NULL,
    "module_id" VARCHAR(40) NOT NULL,
    "body" JSONB NOT NULL,
    "hash" VARCHAR(64) NOT NULL,
    "kb_version" VARCHAR(40) NOT NULL,
    "loaded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "retired_at" TIMESTAMP(3),

    CONSTRAINT "notion_refs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "learning_unit_states_user_id_updated_at_idx" ON "learning_unit_states"("user_id", "updated_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "learning_unit_states_user_id_unit_key_key" ON "learning_unit_states"("user_id", "unit_key");

-- CreateIndex
CREATE INDEX "learning_events_user_id_occurred_at_idx" ON "learning_events"("user_id", "occurred_at" DESC);

-- CreateIndex
CREATE INDEX "learning_events_user_id_kind_occurred_at_idx" ON "learning_events"("user_id", "kind", "occurred_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "learning_events_user_id_event_key_key" ON "learning_events"("user_id", "event_key");

-- CreateIndex
CREATE INDEX "learning_quiz_attempts_user_id_notion_id_answered_at_idx" ON "learning_quiz_attempts"("user_id", "notion_id", "answered_at");

-- CreateIndex
CREATE UNIQUE INDEX "learning_quiz_attempts_user_id_attempt_key_key" ON "learning_quiz_attempts"("user_id", "attempt_key");

-- CreateIndex
CREATE INDEX "formation_free_answers_user_id_created_at_idx" ON "formation_free_answers"("user_id", "created_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "formation_free_answers_user_id_question_key_moment_key" ON "formation_free_answers"("user_id", "question_key", "moment");

-- CreateIndex
CREATE UNIQUE INDEX "formation_deliveries_packet_id_key" ON "formation_deliveries"("packet_id");

-- CreateIndex
CREATE INDEX "formation_deliveries_user_id_delivered_at_idx" ON "formation_deliveries"("user_id", "delivered_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "formation_preferences_user_id_key" ON "formation_preferences"("user_id");

-- CreateIndex
CREATE INDEX "training_ex_antes_user_id_sealed_at_idx" ON "training_ex_antes"("user_id", "sealed_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "training_ex_antes_user_id_ex_ante_key_key" ON "training_ex_antes"("user_id", "ex_ante_key");

-- CreateIndex
CREATE INDEX "formation_contenus_module_id_family_idx" ON "formation_contenus"("module_id", "family");

-- CreateIndex
CREATE UNIQUE INDEX "formation_contenus_family_content_key_key" ON "formation_contenus"("family", "content_key");

-- CreateIndex
CREATE UNIQUE INDEX "notion_refs_notion_id_key" ON "notion_refs"("notion_id");

-- CreateIndex
CREATE INDEX "notion_refs_module_id_idx" ON "notion_refs"("module_id");

-- CreateIndex
CREATE UNIQUE INDEX "training_trades_ex_ante_id_key" ON "training_trades"("ex_ante_id");

-- AddForeignKey
ALTER TABLE "training_trades" ADD CONSTRAINT "training_trades_ex_ante_id_fkey" FOREIGN KEY ("ex_ante_id") REFERENCES "training_ex_antes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "learning_unit_states" ADD CONSTRAINT "learning_unit_states_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "learning_events" ADD CONSTRAINT "learning_events_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "learning_quiz_attempts" ADD CONSTRAINT "learning_quiz_attempts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "formation_free_answers" ADD CONSTRAINT "formation_free_answers_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "formation_deliveries" ADD CONSTRAINT "formation_deliveries_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "formation_preferences" ADD CONSTRAINT "formation_preferences_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_ex_antes" ADD CONSTRAINT "training_ex_antes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- DEBUT-DECLENCHEURS-PEDAGOGIE-V3 (ecrit a la main : Prisma ne modelise pas les declencheurs, la porte 04 les relit)
-- Ajout seul (REGLES §8 ter, Modeles neufs) : learning_events, learning_quiz_attempts et training_ex_antes refusent
-- toute modification et toute suppression directe ; seule la cascade depuis users (effacement du compte, RGPD) passe,
-- parce qu'elle arrive a la profondeur de declencheur 2 (mesure du 2026-09-27 dans une transaction annulee).
CREATE FUNCTION "pedagogie_ajout_seul"() RETURNS trigger LANGUAGE plpgsql AS $pedagogie$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    RAISE EXCEPTION 'pedagogie : % est en ajout seul, modification refusee', TG_TABLE_NAME;
  END IF;
  IF pg_trigger_depth() < 2 THEN
    RAISE EXCEPTION 'pedagogie : % est en ajout seul, suppression directe refusee (seule la cascade du compte passe)', TG_TABLE_NAME;
  END IF;
  RETURN OLD;
END
$pedagogie$;

CREATE FUNCTION "pedagogie_sans_vidage"() RETURNS trigger LANGUAGE plpgsql AS $pedagogie$
BEGIN
  RAISE EXCEPTION 'pedagogie : % est en ajout seul, vidage refuse', TG_TABLE_NAME;
END
$pedagogie$;

CREATE TRIGGER "learning_events_ajout_seul" BEFORE UPDATE OR DELETE ON "learning_events" FOR EACH ROW EXECUTE FUNCTION "pedagogie_ajout_seul"();
CREATE TRIGGER "learning_events_sans_vidage" BEFORE TRUNCATE ON "learning_events" FOR EACH STATEMENT EXECUTE FUNCTION "pedagogie_sans_vidage"();
CREATE TRIGGER "learning_quiz_attempts_ajout_seul" BEFORE UPDATE OR DELETE ON "learning_quiz_attempts" FOR EACH ROW EXECUTE FUNCTION "pedagogie_ajout_seul"();
CREATE TRIGGER "learning_quiz_attempts_sans_vidage" BEFORE TRUNCATE ON "learning_quiz_attempts" FOR EACH STATEMENT EXECUTE FUNCTION "pedagogie_sans_vidage"();
CREATE TRIGGER "training_ex_antes_ajout_seul" BEFORE UPDATE OR DELETE ON "training_ex_antes" FOR EACH ROW EXECUTE FUNCTION "pedagogie_ajout_seul"();
CREATE TRIGGER "training_ex_antes_sans_vidage" BEFORE TRUNCATE ON "training_ex_antes" FOR EACH STATEMENT EXECUTE FUNCTION "pedagogie_sans_vidage"();
-- FIN-DECLENCHEURS-PEDAGOGIE-V3
