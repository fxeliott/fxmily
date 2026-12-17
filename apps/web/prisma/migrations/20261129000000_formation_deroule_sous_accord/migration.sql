-- La facon de repondre sous son accord : le deroule d'une reponse (temps,
-- pauses, effacements, changements de choix ; jamais un mot) ne s'ecrit plus dans la ligne de la reponse. Il devient une
-- ligne de learning_traces de genre 'reponse', ecrite par lib/pedagogie/noter-deroule.ts seulement, avec l'accord lu sous
-- le verrou du suivi ; le retrait de l'accord l'efface avec les autres traces du membre, l'export la porte.
-- Elargissement seul : la contrainte de liste du genre est retiree puis remise avec un genre de plus, dans la meme
-- transaction de migration ; aucune ligne ne la viole (les deux genres d'avant restent permis). Aucune colonne retiree :
-- les colonnes "deroule" de learning_quiz_attempts et de formation_free_answers restent, nulles sur les lignes neuves.
ALTER TABLE "learning_traces" DROP CONSTRAINT "learning_traces_kind";
ALTER TABLE "learning_traces" ADD CONSTRAINT "learning_traces_kind" CHECK ("kind" IN ('carte', 'video', 'reponse'));
