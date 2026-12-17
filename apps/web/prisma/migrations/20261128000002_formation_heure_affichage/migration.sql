-- Lot a6-affichage : l'heure ou le serveur a servi la question d'une reponse ecrite, lue dans le jeton signe que sa
-- page porte (lib/pedagogie/jeton-affichage.ts) ; le temps d'une reponse est sa creation moins cette heure, mesure par
-- le serveur. Les reponses a options l'ont deja (learning_quiz_attempts.presented_at, migration 20260927000000).
-- Additive : une colonne nulle et sans defaut, aucune ligne reecrite, aucun declencheur touche.
ALTER TABLE "formation_free_answers" ADD COLUMN "presented_at" TIMESTAMP(3);
