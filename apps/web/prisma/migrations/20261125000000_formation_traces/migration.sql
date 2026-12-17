-- Les traces de lecture et de video : comment une carte a ete lue ou une video regardee pendant une tranche, dans une
-- table a elles, jamais dans le journal learning_events (lu a chaque page de la formation, et qui refuse toute
-- suppression). La mesure est la liste fermee de lib/pedagogie/traces.ts (nombres et booleens). Ecrite en insertion seule
-- par lib/pedagogie/noter-trace.ts, mais effacable : le refus du suivi efface les traces du membre, donc aucun
-- declencheur ici. Rien ne la lit pour ouvrir une etape.
-- Dans la meme migration : le refus du suivi (formation_preferences.suivi_refuse, vrai par defaut : aucun suivi tant
-- qu'il ne l'accepte pas, article 82), et la sortie de learning_unit_states, qui n'a jamais eu d'ecrivain. Une ligne y serait une surprise a
-- lire, pas a effacer : le controle passe AVANT tout le reste, la migration echoue alors sans rien changer.
-- Additive pour le reste : l'ancien code ignore la table neuve et la colonne. Seul l'ancien export du compte lit encore
-- learning_unit_states (la base migre d'abord, le code suit).
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM "learning_unit_states") THEN
        RAISE EXCEPTION 'learning_unit_states porte au moins une ligne : a lire avant de la retirer';
    END IF;
END $$;

-- CreateTable
CREATE TABLE "learning_traces" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "trace_key" VARCHAR(64) NOT NULL,
    "kind" VARCHAR(16) NOT NULL,
    "unit_key" VARCHAR(64) NOT NULL,
    "visite" VARCHAR(64) NOT NULL,
    "payload" JSONB NOT NULL,
    "content_hash" VARCHAR(64),
    "occurred_at" TIMESTAMP(3) NOT NULL,
    "recorded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "learning_traces_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "learning_traces_kind" CHECK ("kind" IN ('carte', 'video'))
);

-- CreateIndex
CREATE INDEX "learning_traces_user_id_unit_key_recorded_at_idx" ON "learning_traces"("user_id", "unit_key", "recorded_at");

-- CreateIndex
CREATE UNIQUE INDEX "learning_traces_user_id_trace_key_key" ON "learning_traces"("user_id", "trace_key");

-- AddForeignKey
ALTER TABLE "learning_traces" ADD CONSTRAINT "learning_traces_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AlterTable
ALTER TABLE "formation_preferences" ADD COLUMN "suivi_refuse" BOOLEAN NOT NULL DEFAULT true;

-- DropTable (vide : controle en tete de migration)
DROP TABLE "learning_unit_states";
