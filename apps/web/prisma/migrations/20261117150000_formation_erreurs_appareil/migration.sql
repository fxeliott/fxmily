-- Les erreurs du navigateur dans la formation, comptees par jour (heure de Paris) et par
-- classe d'appareil. Additive : une table neuve, rien d'autre ne change. Aucune donnee de membre : ni user_id, ni texte
-- d'erreur, ni page ; la classe est deduite par le serveur (lib/pedagogie/erreurs-appareil.ts, meme liste que la contrainte).
-- Ecrite par app/api/formation/erreur/route.ts seule (un INSERT ... ON CONFLICT, atomique), lue par
-- scripts/formation-chiffres.ts seul.
CREATE TABLE "formation_erreurs_appareil" (
    "jour" DATE NOT NULL,
    "classe" TEXT NOT NULL,
    "compte" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "formation_erreurs_appareil_pkey" PRIMARY KEY ("jour","classe"),
    CONSTRAINT "formation_erreurs_appareil_classe" CHECK ("classe" IN ('iphone', 'android', 'ordinateur'))
);
