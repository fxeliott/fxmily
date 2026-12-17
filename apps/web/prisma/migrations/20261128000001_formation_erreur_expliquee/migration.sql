-- Lot a1-certitude : la raison qu'un membre donne a une de ses erreurs, un genre de plus au journal
-- d'apprentissage (lib/pedagogie/evenements.ts, RAISONS_ERREUR), ecrite une fois par tentative sous une cle derivee
-- de la tentative. A part : rien dans cette migration ne l'emploie (Postgres refuse d'employer une valeur d'enum dans
-- la transaction qui l'ajoute) ; son premier emploi vient du code. Additive : aucune table ni aucun declencheur touche.
ALTER TYPE "LearningEventKind" ADD VALUE IF NOT EXISTS 'erreur_expliquee';
