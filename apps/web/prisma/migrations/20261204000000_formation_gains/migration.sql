-- Tes maitrises: the gains his answers proved, one row per tier of a family, level or badge
-- (lib/pedagogie/maitrises.ts, written by lib/pedagogie/maitrises-ecriture.ts). A new table and a new enum: no existing
-- table is changed, no row is rewritten. Append-only like learning_events: the same two functions of the migration
-- 20260927000000_pedagogie_v3_modeles, reused as they are; only the cascade from users (account deletion) passes.

-- CreateEnum
CREATE TYPE "FormationGainGenre" AS ENUM ('palier', 'niveau', 'badge');

-- CreateTable
CREATE TABLE "formation_gains" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "genre" "FormationGainGenre" NOT NULL,
    "cle" VARCHAR(96) NOT NULL,
    "gagne_le" TIMESTAMP(3) NOT NULL,
    "preuve" JSONB NOT NULL,
    "version_regle" SMALLINT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "formation_gains_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "formation_gains_user_id_cle_key" ON "formation_gains"("user_id", "cle");

-- AddForeignKey
ALTER TABLE "formation_gains" ADD CONSTRAINT "formation_gains_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- The key is one of the closed list, never a phrase: its kind, then lower-case words, then a tier rank for a tier.
ALTER TABLE "formation_gains" ADD CONSTRAINT "formation_gains_cle" CHECK ("cle" ~ '^(palier:[a-z0-9]+(-[a-z0-9]+)*:[1-5]|niveau:[a-z0-9]+(-[a-z0-9]+)*|badge:[a-z0-9]+(-[a-z0-9]+)*)$');
ALTER TABLE "formation_gains" ADD CONSTRAINT "formation_gains_version_regle" CHECK ("version_regle" > 0);
-- The kind of a gain is the prefix of its key: a key of one kind is never stored under another.
ALTER TABLE "formation_gains" ADD CONSTRAINT "formation_gains_genre_cle" CHECK (split_part("cle", ':', 1) = "genre"::text);

-- DEBUT-DECLENCHEURS-FORMATION-GAINS (written by hand: Prisma does not model triggers)
CREATE TRIGGER "formation_gains_ajout_seul" BEFORE UPDATE OR DELETE ON "formation_gains" FOR EACH ROW EXECUTE FUNCTION "pedagogie_ajout_seul"();
CREATE TRIGGER "formation_gains_sans_vidage" BEFORE TRUNCATE ON "formation_gains" FOR EACH STATEMENT EXECUTE FUNCTION "pedagogie_sans_vidage"();
-- FIN-DECLENCHEURS-FORMATION-GAINS
