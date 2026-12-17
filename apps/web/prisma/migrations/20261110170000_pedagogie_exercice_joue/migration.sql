-- A12 (2026-11-10) : rien de ce qu'un membre fait dans un exercice ne se perd. Un genre de plus au journal
-- d'apprentissage : « exercice_joue », une ligne par geste (simulateur, vingt avenirs, quatre cases), contrat strict
-- dans lib/pedagogie/evenements.ts. La valeur est ajoutee seule : Postgres ne laisse pas l'employer dans la
-- transaction qui la cree ; son premier emploi vient du code, apres cette migration (comme 20260506200000).
ALTER TYPE "LearningEventKind" ADD VALUE IF NOT EXISTS 'exercice_joue';
