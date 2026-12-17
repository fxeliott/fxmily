-- Le deroule de chaque reponse : comment le membre repond (temps, pauses, combien de fois il efface ou change de choix),
-- jamais les mots qu'il efface. Additive : deux colonnes JSONB vides par defaut, rien d'autre ne change ; l'ancien code les
-- ignore (la base migre d'abord). Ecrites a la creation de la ligne par app/(pedagogie)/formation/actions.ts, lues par
-- l'export du compte seul ; schemas stricts (nombres et booleens) dans lib/pedagogie/deroule.ts.
ALTER TABLE "formation_free_answers" ADD COLUMN "deroule" JSONB;

ALTER TABLE "learning_quiz_attempts" ADD COLUMN "deroule" JSONB;
