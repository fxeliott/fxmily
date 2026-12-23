-- Un test de fin de module ou une revision ouverts puis quittes laissent une ligne : le genre 'ecran' de learning_traces,
-- sous le meme accord que les cartes, et seulement sous des mots qui l'annoncent (lib/pedagogie/noter-trace.ts).
-- Elargissement seul : la contrainte de liste du genre est retiree puis remise avec un genre de plus, dans la meme
-- transaction de migration ; aucune ligne ne la viole (les trois genres d'avant restent permis). Aucune colonne neuve : la
-- forme 2 d'une carte et d'une video tient dans payload, et schema_version dit laquelle est la ligne.
ALTER TABLE "learning_traces" DROP CONSTRAINT "learning_traces_kind";
ALTER TABLE "learning_traces" ADD CONSTRAINT "learning_traces_kind" CHECK ("kind" IN ('carte', 'video', 'reponse', 'ecran'));
