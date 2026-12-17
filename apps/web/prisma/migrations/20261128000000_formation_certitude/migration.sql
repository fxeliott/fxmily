-- K2C : a quel point le membre etait sur de sa reponse, donne avec elle avant la correction (« Je devine », « Plutot
-- sur », « Certain »). Colonne nullable : les lignes d'avant, et une page chargee avant la mise a jour, n'en ont pas ;
-- une reponse ne se perd jamais faute de certitude. Liste fermee par contrainte, la meme que CERTITUDES
-- (lib/pedagogie/etats.ts). La table reste en ajout seul : ses declencheurs refusent toute modification d'une ligne,
-- la certitude s'ecrit avec la ligne, jamais apres ; ajouter une colonne et sa contrainte n'en modifie aucune.
ALTER TABLE "learning_quiz_attempts" ADD COLUMN "certitude" VARCHAR(8);

ALTER TABLE "learning_quiz_attempts" ADD CONSTRAINT "learning_quiz_attempts_certitude" CHECK ("certitude" IS NULL OR "certitude" IN ('devine', 'plutot', 'certain'));
