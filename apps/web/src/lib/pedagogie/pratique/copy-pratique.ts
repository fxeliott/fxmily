/**
 * Interface copy of the practice, by the convention of `copy.ts` (flat dotted keys, « tu », no French string in a JSX).
 * The texts of an exercise are never here: they come from its file. Never an amount, a balance, a gain, a ranking.
 */
const INSECABLE = String.fromCharCode(0xa0);

export const COPY_PRATIQUE = {
  'pratique.surtitre': 'Pratique sur {instrument}',
  'pratique.graphique': 'Graphique {unite} de {instrument}',
  'pratique.unite': `Unité${INSECABLE}: {unite}`,
  'pratique.moment': "{date}, avant l'ouverture",
  'pratique.etape': 'Décision {n} sur {total}',
  'pratique.zone.consigne': 'Touche la bande de la zone que tu retiens.',
  'pratique.zone.nom': 'Zone {nom}',
  'pratique.decisions.titre': 'Tes décisions',
  'pratique.note.titre': 'La note de ton processus',
  'pratique.note.intro': 'Chaque décision comparée au plan, avant de voir la suite du marché.',
  'pratique.note.chiffre': '{n} sur {total}',
  'pratique.note.suivent': 'décisions suivent le plan',
  'pratique.note.suit': 'décision suit le plan',
  'pratique.note.ta-decision': 'Ta décision',
  'pratique.note.plan': 'Le plan',
  'pratique.note.plan-dit': `Le plan${INSECABLE}: {plan}`,
  'pratique.note.juste': 'Conforme',
  'pratique.note.ecart': 'À revoir',
  'pratique.note.libre': 'Sans note',
  'pratique.note.regles': 'Les règles de ce passage ({n})',
  'pratique.film.lancer': 'Voir la semaine',
  'pratique.film.titre': 'La semaine qui a suivi',
  'pratique.film.coupe': '{jour}, clôture',
  'pratique.film.cloture-vendredi': 'Clôture du vendredi',
  'pratique.film.cloture': 'Dernière clôture vue',
  'pratique.film.a-l-ouverture': "À l'ouverture, Eliott a dit",
  'pratique.correction.ecart': "Là où ta lecture s'écarte du plan",
  'pratique.correction.juste.titre': 'Le pas le plus délicat',
  'pratique.correction.juste.intro': 'Toutes tes décisions suivent le plan.',
  'pratique.correction.ses-mots': "Ce qu'Eliott a dit en direct",
  'pratique.correction.regle': 'La règle',
  'pratique.correction.minute': 'à {minute} de son analyse',
  'pratique.cadran.titre': 'On juge la décision, pas le résultat',
  'pratique.cadran.phrase': 'Une bonne décision peut perdre, une mauvaise peut gagner.',
  'pratique.cadran.juste': 'Décision conforme',
  'pratique.cadran.a-revoir': 'Décision à revoir',
  'pratique.cadran.a-baisse': 'Le marché a baissé',
  'pratique.cadran.n-a-pas-baisse': "Le marché n'a pas baissé",
  'pratique.cadran.ici': 'Ce passage',
  'pratique.suite.titre': 'Le même pari',
  'pratique.suite.consigne': 'Une question pour réfléchir, sans note.',
  'pratique.suite.voir': "Voir ce qu'il a fait",
  'pratique.liste.titre': 'La pratique',
  'pratique.liste.intro':
    'Des moments réels du marché, à lire comme en direct. Du plus simple au plus exigeant.',
  'pratique.liste.fermee': "La pratique s'ouvre quand tu as fini le module {n}.",
  'pratique.liste.vide': "Aucun exercice pour l'instant.",
  'pratique.liste.notions': 'Notions {notions}',
  'pratique.liste.fait': 'Fait',
  'pratique.liste.a-faire': 'À faire',
  'pratique.liste.commencer': 'Commencer',
  'pratique.fin.suivant': 'Exercice suivant',
  'pratique.fin.liste': 'Retour à la pratique',
} as const satisfies Readonly<Record<string, string>>;

export type ClePratique = keyof typeof COPY_PRATIQUE;

/** Fills `{nom}` with its value ; a name without a value stays as written, so a forgotten one shows. */
export const remplir = (texte: string, valeurs: Readonly<Record<string, string | number>>) =>
  texte.replace(/\{(\w+)\}/g, (brut, nom: string) =>
    nom in valeurs ? String(valeurs[nom]) : brut,
  );
