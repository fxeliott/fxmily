-- The trades a member let go, noted in one touch: the day, the pair and the gate that said no (lib/pedagogie/refus.ts). A
-- new table: no existing table is changed, no row is rewritten. No id and no hour: the four columns are the key, so the
-- same gate on the same pair the same day is one row, and nothing in the row tells the minute. Not append-only: the
-- member may take a refusal back. It leaves with the account.

-- CreateTable
CREATE TABLE "formation_refus" (
    "user_id" TEXT NOT NULL,
    "jour" DATE NOT NULL,
    "paire" VARCHAR(12) NOT NULL,
    "porte" VARCHAR(16) NOT NULL,

    CONSTRAINT "formation_refus_pkey" PRIMARY KEY ("user_id","jour","paire","porte")
);

-- AddForeignKey
ALTER TABLE "formation_refus" ADD CONSTRAINT "formation_refus_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- The nine gates, a closed list. The pairs are checked by the server, as in the journal: a new one needs no migration.
ALTER TABLE "formation_refus" ADD CONSTRAINT "formation_refus_porte" CHECK ("porte" IN ('biais', 'extreme', 'origine', 'structure', 'deja-fait', 'meme-pari', 'meme-moteur', 'marge', 'brouillard'));
