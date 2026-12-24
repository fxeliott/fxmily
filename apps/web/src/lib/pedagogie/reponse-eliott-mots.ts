/**
 * The words of the request to the owner and of his answer. A_APPROUVER: proposed wording, none of them approved by the
 * owner yet. Shown nowhere while the setting is off (`reponse-eliott-reglage.ts`) ; the errors reuse the sentences of
 * copy.ts, already approved.
 */
export const A_APPROUVER = {
  // Under his written answer, in the card.
  'demander.bouton': 'Demander à Eliott',
  'demander.aide': "Eliott recevra ta réponse et pourra t'écrire ici.",
  'demander.envoye': 'Envoyé à Eliott.',
  // The owner's answer, under his.
  'reponse.titre': "Eliott t'a répondu",
  'reponse.sienne': 'Ta réponse',
  'reponse.le': 'Le {date}',
  'reponse.corrigee': 'Corrigée le {date}',
  // The home of the formation.
  'accueil.relire': "Relire ce qu'Eliott t'a écrit",
  /**
   * The sentence of « Avant de commencer » (`qui-lit.phrase`, copy.ts) says today that nobody answers. It takes these
   * words in copy.ts the day the owner accepts them, with a new version of the screen (`mots-du-suivi.ts`) ; until
   * then the setting stays off whatever its value.
   */
  'qui-lit.phrase':
    'Ce que tu envoies est enregistré. Eliott peut le lire, aucun autre membre ne le voit. Dans une carte, tu peux lui demander de te répondre.',
  /**
   * The privacy text, section 9 (`PRIVACY_SECTION_9`), one line more in « Ce que l'app garde »: the setting waits for it.
   */
  'confidentialite.garde':
    'ce que tu demandes à Eliott sous une de tes réponses, ce qu’il te répond (ses corrections comprises), et quand tu l’as lu ;',
} as const;
