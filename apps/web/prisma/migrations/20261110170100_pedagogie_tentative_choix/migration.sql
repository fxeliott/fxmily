-- A12 (2026-11-10) : ce que le membre a repondu a une question (le texte de chaque option choisie, lu par le serveur
-- dans l'item qu'il a juge). Jusqu'ici seul « juste ou faux » restait. Colonne nullable : les lignes d'avant restent
-- telles quelles (la table est en ajout seul, ses declencheurs refusent toute modification d'une ligne ; ajouter une
-- colonne n'en modifie aucune).
-- AlterTable
ALTER TABLE "learning_quiz_attempts" ADD COLUMN "choix" JSONB;
