-- B3 (2026-11-11) : l'interrupteur d'ouverture de la formation. Une table creee VIDE : aucune ligne se lit
-- `fermee`, la mise en ligne est fermee par construction. Une seule ligne possible, d'id `ouverture`.
CREATE TYPE "FormationEtatOuverture" AS ENUM ('fermee', 'test', 'tous');

CREATE TABLE "formation_reglage" (
    "id" TEXT NOT NULL,
    "etat" "FormationEtatOuverture" NOT NULL,
    "comptes_test" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "comptes_test_vus" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "ouverte_le" TIMESTAMP(3),
    "maj_le" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "formation_reglage_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "formation_reglage_une_ligne" CHECK ("id" = 'ouverture')
);

-- P6 c (B3) : l'accord d'un compte de test, un genre de plus au journal d'apprentissage, ecrit une seule fois sous
-- une seule cle (lib/pedagogie/evenements.ts, CLE_ACCORD). Rien dans cette migration ne l'emploie : Postgres (12 et
-- plus) accepte l'ajout dans la transaction qui le cree tant qu'elle ne l'emploie pas ; son premier emploi vient du code.
ALTER TYPE "LearningEventKind" ADD VALUE IF NOT EXISTS 'accord_testeur';

-- Z3 (B3) : un compte efface ne laisse pas son identifiant dans le reglage. Apres la suppression d'une ligne de
-- "users" (la purge du compte), son id sort de "comptes_test" et de "comptes_test_vus" ; sans effet si la ligne du
-- reglage est absente ou ne le porte pas. Meme forme que les declencheurs de 20260927000000_pedagogie_v3_modeles.
CREATE FUNCTION "formation_reglage_oublie_compte"() RETURNS trigger LANGUAGE plpgsql AS $formation$
BEGIN
  UPDATE "formation_reglage"
     SET "comptes_test" = array_remove("comptes_test", OLD."id"),
         "comptes_test_vus" = array_remove("comptes_test_vus", OLD."id"),
         "maj_le" = CURRENT_TIMESTAMP
   WHERE "id" = 'ouverture'
     AND (OLD."id" = ANY ("comptes_test") OR OLD."id" = ANY ("comptes_test_vus"));
  RETURN OLD;
END
$formation$;

CREATE TRIGGER "users_oublie_formation_reglage" AFTER DELETE ON "users" FOR EACH ROW EXECUTE FUNCTION "formation_reglage_oublie_compte"();
