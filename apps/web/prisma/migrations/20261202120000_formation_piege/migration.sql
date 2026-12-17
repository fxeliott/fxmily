-- Le code de l'idee fausse que vise l'option qu'il a choisie, lu par le serveur dans la question de cas qu'il
-- juge (lib/pedagogie/choix-cas.ts, piegeChoisi) ; la revision suivante de la notion peut viser la meme idee. Additive :
-- une colonne nulle et sans defaut, aucune ligne reecrite, aucun declencheur touche ; la table reste en ajout seul. La
-- contrainte n'admet que des minuscules, des chiffres et des tirets : jamais une phrase, jamais un mot du membre.
ALTER TABLE "learning_quiz_attempts" ADD COLUMN "piege" VARCHAR(64);

ALTER TABLE "learning_quiz_attempts" ADD CONSTRAINT "learning_quiz_attempts_piege" CHECK ("piege" IS NULL OR "piege" ~ '^[a-z0-9]+(-[a-z0-9]+)*$');
