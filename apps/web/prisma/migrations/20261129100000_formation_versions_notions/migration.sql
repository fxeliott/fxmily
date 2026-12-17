-- Une version sur chaque ligne, et la notion de chaque trace (lot a6-donnees, A6.3 et A6.4). Ajout seul : aucune colonne
-- retiree, aucune ligne reecrite.
-- schema_version : la forme de la ligne ; 1 pour toute forme ecrite aujourd'hui, posee par le defaut de la base (aucun
-- ecrivain ne l'envoie) ; une forme future ecrira son numero. Un defaut constant ne reecrit pas la table (PostgreSQL 11 et
-- plus : la valeur est gardee dans le catalogue) et ne touche aucune ligne : les declencheurs « ajout seul » de
-- learning_events (BEFORE UPDATE OR DELETE, FOR EACH ROW, migration 20260927000000_pedagogie_v3_modeles) ne se
-- declenchent pas sur un ALTER TABLE, et une ligne d'avant se relit avec 1.
-- notions : les notions d'une trace, lues par le serveur, jamais recues du navigateur : toutes celles de la carte servie
-- (une carte peut en enseigner plusieurs, d'ou une liste JSON et non une seule valeur), ou celle de la question pour une
-- reponse ; nulle pour une video et sur les lignes d'avant.
ALTER TABLE "learning_events" ADD COLUMN "schema_version" SMALLINT NOT NULL DEFAULT 1;
ALTER TABLE "learning_traces" ADD COLUMN "schema_version" SMALLINT NOT NULL DEFAULT 1;
ALTER TABLE "learning_traces" ADD COLUMN "notions" JSONB;
