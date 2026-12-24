-- What passes between a member and the owner under one written answer: the member's request, the owner's words (a
-- correction is a new row, the ones before stay), the mark that he read them (lib/pedagogie/reponse-eliott.ts). A new
-- table: no existing table is changed, no row is rewritten. Append-only like learning_events: the same two functions of
-- the migration 20260927000000_pedagogie_v3_modeles, reused as they are ; only a cascade passes (the account deleted, or
-- the answer erased on the member's request).

-- CreateTable
CREATE TABLE "formation_echanges" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "free_answer_id" TEXT NOT NULL,
    "genre" VARCHAR(16) NOT NULL,
    "cle" VARCHAR(64) NOT NULL,
    "auteur_id" TEXT NOT NULL,
    "texte" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "formation_echanges_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "formation_echanges_user_id_idx" ON "formation_echanges"("user_id");

-- CreateIndex
CREATE INDEX "formation_echanges_genre_created_at_idx" ON "formation_echanges"("genre", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "formation_echanges_free_answer_id_cle_key" ON "formation_echanges"("free_answer_id", "cle");

-- AddForeignKey
ALTER TABLE "formation_echanges" ADD CONSTRAINT "formation_echanges_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "formation_echanges" ADD CONSTRAINT "formation_echanges_free_answer_id_fkey" FOREIGN KEY ("free_answer_id") REFERENCES "formation_free_answers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- A closed list, and words on the owner's rows only, never empty.
ALTER TABLE "formation_echanges" ADD CONSTRAINT "formation_echanges_genre" CHECK ("genre" IN ('demande', 'reponse', 'lue'));
ALTER TABLE "formation_echanges" ADD CONSTRAINT "formation_echanges_texte" CHECK (("genre" = 'reponse') = ("texte" IS NOT NULL) AND ("texte" IS NULL OR btrim("texte") <> ''));

-- DEBUT-DECLENCHEURS-FORMATION-ECHANGES (written by hand: Prisma does not model triggers)
CREATE TRIGGER "formation_echanges_ajout_seul" BEFORE UPDATE OR DELETE ON "formation_echanges" FOR EACH ROW EXECUTE FUNCTION "pedagogie_ajout_seul"();
CREATE TRIGGER "formation_echanges_sans_vidage" BEFORE TRUNCATE ON "formation_echanges" FOR EACH STATEMENT EXECUTE FUNCTION "pedagogie_sans_vidage"();
-- FIN-DECLENCHEURS-FORMATION-ECHANGES
