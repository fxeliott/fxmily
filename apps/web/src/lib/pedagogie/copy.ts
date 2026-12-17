/**
 * Interface copy of the pedagogy module. All of it, in one place.
 *
 * contrat : REGLES §8 (two voices: the app and the AI say "tu" ; only keys prefixed `citation.`
 * carry "vous", "votre", "vos" ; no French string in a JSX), §12 (the one true sentence on who
 * reads ; the tier sentence), §13 and AI Act art. 50 (the member is told he reads an AI).
 *
 * Flat dotted keys, one per line ; later phases append at the end of the object, never reorder.
 * `{n}` and `{preuve}` are filled by the caller from named constants, never typed here. Every value
 * goes through `formulesInterdites` in a unit test. Only `import type` and no import at all here:
 * the phase gate loads this file with Node's type stripping.
 */
export const COPY = {
  'test.libelle': 'Vérifie ce que tu sais faire',
  'test.preuve': 'identifié sur {n} items distincts',
  'palier.phrase': 'Un palier mesure ce que tu as travaillé, pas une aptitude à trader.',
  'palier.installe.nom': 'Installé',
  'palier.installe.ensuite': 'Et ensuite\u00a0: les prop firms et la compréhension de marché.',
  'palier.lecteur-de-marche.nom': 'Lecteur de marché',
  'palier.lecteur-de-marche.ensuite':
    "Et ensuite\u00a0: l'analyse technique et la gestion, avec deux comptes rendus déposés.",
  'palier.redacteur-de-plans.nom': 'Rédacteur de plans',
  'palier.redacteur-de-plans.ensuite':
    'Et ensuite\u00a0: la routine de pratique, qui continue sans fin.',
  'etat-module.a-faire': 'À faire',
  'etat-module.en-cours': 'En cours',
  'etat-module.depose': 'Déposé',
  'etat-module.valide': 'Validé',
  'etat-notion.non-travaillee': 'Pas encore travaillée',
  'etat-notion.en-cours': 'En cours',
  'etat-notion.acquise': 'Acquise',
  'etat-notion.a-revoir': 'À revoir',
  'etape.fermee': "Cette étape s'ouvre quand {preuve}.",
  'preuve.premiere-visite': 'tu arrives dans le parcours',
  'preuve.module-precedent-franchi': 'tu as franchi le module précédent',
  'preuve.video-lue-ou-declaree':
    "tu as regardé la vidéo, ou tu as dit l'avoir déjà vue et répondu juste à une question",
  'preuve.interaction-de-carte-soumise': 'tu as répondu à un exercice du cours',
  'preuve.auto-evaluation-deposee': 'tu as déposé ton auto-évaluation',
  'preuve.question-libre-deposee': 'tu as répondu à la question libre',
  'preuve.test-tente': 'tu as tenté « Vérifie ce que tu sais faire »',
  'preuve.compte-rendu-depose': 'tu as déposé ton compte rendu',
  // Product decision: the return on his sentence opens the module.
  'preuve.seance': "tu as passé l'écran « Ta phrase, en vraie séance »",
  'seance.titre': 'Ta phrase, en vraie séance',
  'seance.rappel': 'Ta phrase de la fin du module précédent',
  // On the waiting screen no module comes after his
  // sentence, so « précédent » is wrong ; the module done is named, its number from the data.
  'seance.attente.rappel': 'Ta phrase de la fin du module {n}',
  // Product decision: the session may have been played alone ; it says what was missing.
  'seance.question':
    "Dis en une ligne comment ta phrase s'est passée en vraie séance, et, si tu l'as faite seul, ce qui t'a manqué.",
  'seance.pas-encore': 'Pas encore tradé',
  // Stored as his answer when he touches the button ; `/admin/formation/reponses` compares with it to say « bouton
  // touché » : a rewording drops that label on the rows already stored (its test writes the sentence whole).
  'seance.pas-encore.reponse': 'Pas encore tradé.',
  'seance.rangee': "C'est noté. Le module s'ouvre.",
  'seance.ouvert': "Le module s'ouvre.",
  'seance.erreur': "Rien n'est parti. Réessaie.",
  // A gesture over the bound of sends. A gesture has no text, so it never speaks of one.
  // Proposed wording.
  'seance.limite':
    "Trop d'envois d'un coup, rien n'est parti. Souffle trente secondes, puis réessaie.",
  // The waiting screen once the last
  // published module is done. No promise to tell him (nothing writes to a member when a module is
  // published) ; a published module is « disponible », never « ouvert ». The numbers come from the data.
  'attente.titre': 'Le module\u00a0{n} est fait.',
  'attente.ligne':
    "Le module {m} arrive\u00a0: il apparaîtra ici dès qu'il est disponible. En attendant, tu peux revoir le module {n}.",
  'seance.attente.question':
    "Après ta prochaine vraie séance, dis en une ligne comment ta phrase s'est passée, et, si tu l'as faite seul, ce qui t'a manqué.",
  'seance.attente.rangee': "C'est noté.",
  'seance.sans-phrase':
    "Tu n'avais pas écrit de phrase « si... alors » à la fin du module précédent. Continue pour ouvrir le module.",
  'ia.divulgation':
    "Ces messages sont écrits par l'accompagnement Fxmily, une IA. Tes comptes rendus sont corrigés par Eliott.",
  // Product decision: the sentence said an AI read, treated and
  // answered ; none is wired at the opening of module 1 and the legal texts name none for the formation. It says
  // what exists, in the words of the privacy text (section 9: « Eliott [...] peut aussi les lire [...] ; aucun autre
  // membre ne les voit. »). The AI comes later, with its legal texts and the words of this entry.
  // The tracking of his reading is off until he accepts it, on the screen « Avant de
  // commencer », seen once before his first card. That screen says who reads, in these words, and asks
  // the tracking apart ; the entry carries neither any more. There is no notice e-mail.
  'qui-lit.phrase':
    "Ce que tu envoies est enregistré. Eliott peut le lire, aucun autre membre ne le voit. Personne ne te répond ici pour l'instant.",
  // The « Tes choix » block (at the foot of the Formation page, and on the screen « Avant de commencer »): his
  // reviews and the tracking of his reading, each with its link, its confirmation and its two buttons, a key each.
  'choix.titre': 'Tes choix',
  'choix.revisions.actives': 'Tes révisions sont actives\u00a0: un point raté revient plus tard.',
  'choix.revisions.arreter': 'Les arrêter',
  'choix.revisions.confirmer':
    'Arrêter tes révisions\u202f? Un point raté ne reviendra plus. Le cours reste le même, et tu peux les reprendre quand tu veux.',
  'choix.revisions.oui': 'Oui, les arrêter',
  'choix.revisions.non': 'Non, les garder',
  'choix.revisions.arretees': 'Tu as arrêté tes révisions.',
  'choix.revisions.reprendre': 'Les reprendre',
  // The four lines of « Tes choix » say what the consent covers,
  // the way he answers included.
  'choix.suivi.actif': "L'app note comment tu lis les cartes, regardes les vidéos et réponds.",
  'choix.suivi.refuser': 'Refuser ce suivi',
  'choix.suivi.confirmer':
    "Refuser ce suivi\u202f? L'app arrête de noter comment tu lis, regardes et réponds, et efface ce qu'elle avait noté. Ta vidéo ne reprendra plus où tu l'avais laissée. Tes réponses, ta certitude et le temps de chaque réponse restent gardés.",
  'choix.suivi.oui': 'Oui, je refuse',
  'choix.suivi.non': 'Non, je le garde',
  'choix.suivi.refuse':
    'Tu as refusé le suivi de ta lecture, de tes vidéos et de ta façon de répondre.',
  'choix.suivi.accepter': 'Accepter ce suivi',
  // The tracking is off until he accepts it ; never accepted nor refused, its line says so,
  // with the one touch that accepts it (`choix.suivi.accepter`).
  'choix.suivi.jamais':
    "L'app ne note pas comment tu lis les cartes, regardes les vidéos et réponds.",
  // The screen « Avant de commencer » (/formation/avant-de-commencer), seen once, at the
  // first « Commencer » of a member who has made no choice of tracking yet: who reads (`qui-lit.phrase`), his
  // reviews (the line of « Tes choix »), and the one real question, the tracking of his reading, with two buttons of
  // the same size and colour that both start the module (refusing as simple as accepting).
  'avant-de-commencer.surtitre': 'Avant de commencer',
  'avant-de-commencer.titre': 'Ton suivi, tes choix',
  'avant-de-commencer.revisions.titre': 'Tes révisions',
  'avant-de-commencer.suivi.titre': 'Le suivi de ta lecture',
  'avant-de-commencer.suivi.texte':
    "Tu veux que l'app note aussi comment tu lis les cartes, regardes les vidéos et réponds (où tu hésites, ce que tu effaces)\u202f? Eliott verra où tu vas vite, où tu reviens et où tu bloques, pour t'aider là où il faut. Et ta vidéo reprendra là où tu l'as laissée.",
  'avant-de-commencer.accepter': 'Accepter et commencer',
  'avant-de-commencer.refuser': 'Refuser et commencer',
  'avant-de-commencer.changer': "Tu peux changer d'avis quand tu veux, dans « Tes choix ».",
  'lecon.tout-afficher': 'Tout afficher',
  'test.entrelacement':
    "Les questions sont mélangées exprès\u00a0: c'est plus dur sur le moment, et c'est ce qui fait retenir.",
  'glossaire.module':
    'Une partie du parcours, portée par sa vidéo principale ou par ses fiches datées.',
  'glossaire.etape':
    "Ce qui s'ouvre quand tu produis une preuve légère\u00a0: une vidéo vue, une réponse, un dépôt.",
  'glossaire.carte': 'Un chapitre du cours écrit, attaché à un passage minuté de la vidéo.',
  'glossaire.bloc':
    "Un élément d'une carte\u00a0: définition, schéma, exercice, citation, et les autres types.",
  'glossaire.notion': 'Une idée de la méthode, reliée aux minutes de la vidéo où Eliott la montre.',
  'glossaire.enonce':
    "Une phrase d'une notion, marquée selon ce qu'elle est\u00a0: un fait, une consigne, un avis.",
  'glossaire.test-de-notion': 'Des questions à réponse fixe, mélangées, corrigées sans aucune IA.',
  'glossaire.question-libre':
    "Une question ouverte, jamais notée\u00a0: l'accompagnement la lit et te répond.",
  'glossaire.auto-evaluation': 'Ce que tu dis savoir faire.',
  'glossaire.exercice-de-replay':
    'Une fiche à jouer sur un replay TradingView, rubrique par rubrique.',
  'glossaire.compte-rendu':
    "Ce que tu déposes après un exercice de replay\u00a0: l'avant est scellé avant que tu écrives l'après.",
  'glossaire.correction':
    "La grille et le court texte d'Eliott sur ton compte rendu, jamais une note.",
  'glossaire.satellite': "Le replay d'une réunion rattaché à un module, découpé en chapitres.",
  'glossaire.palier': 'Un repère calculé, nommé par ce que tu as travaillé.',
  'glossaire.routine': 'La pratique au long cours\u00a0: elle continue, elle ne se termine jamais.',
  'glossaire.passage': "Une réponse écrite de l'accompagnement, jamais une conversation.",
  'glossaire.ichor':
    "L'outil qu'Eliott consulte pour l'analyse fondamentale et macro. Tu apprends à le lire\u202f; rien n'est branché dans l'app.",
  // Pages, rail, player facade, the seven screen states of REGLES §12.
  'formation.titre': 'Formation',
  'formation.retour': 'Retour au parcours',
  'formation.retour-module': 'Retour au module',
  'formation.etapes': 'Les étapes du module',
  'formation.carte.lien': 'Chapitre {n}',
  'rail.titre': 'Ton parcours',
  // The two arrows of the row at a desk, said to a screen reader.
  'rail.precedents': 'Modules précédents',
  'rail.suivants': 'Modules suivants',
  'rail.apprendre': 'Apprendre',
  'rail.pratiquer': 'Pratiquer',
  'rail.module': 'Module {n}',
  'module.independance-education.nom': 'Indépendance et éducation',
  'module.parametres-tradingview.nom': 'Paramètres TradingView',
  'module.prop-firms.nom': 'Prop firms',
  'module.comprehension-de-marche.nom': 'Compréhension de marché',
  'module.analyse-technique-et-gestion.nom': 'Analyse technique et gestion',
  'module.gestion-du-risque.nom': 'Gestion du risque',
  'module.sites-importants.nom': 'Sites importants',
  'palier.titre': 'Ton palier',
  'palier.aucun':
    'Pas encore de palier\u00a0: le premier se calcule quand les deux premiers modules sont validés.',
  'etape.type.video': 'La vidéo',
  'etape.type.carte': 'Le cours écrit',
  'etape.type.auto-evaluation': 'Ton auto-évaluation',
  'etape.type.question-libre': 'La question libre',
  'etape.type.compte-rendu': 'Ton compte rendu',
  'etape.ouverte': 'Ouverte',
  'etape.faite': 'Faite',
  'lecteur.titre': 'Vidéo du module {n}',
  // Shown under « Regarder la vidéo » (written before, shown nowhere): what loads from Vimeo, and when.
  'lecteur.tiers':
    'Rien ne se charge depuis Vimeo avant ton clic. Ensuite, Vimeo lit la vidéo avec son réglage « ne pas suivre »\u00a0: il ne pose que des cookies de sécurité contre les robots.',
  // The label on a video he had started ; `{min}` is filled at display time.
  'lecteur.reprise': 'Reprise à {min} min',
  'etat-ecran.module-a-venir.titre': 'À venir',
  'etat-ecran.module-a-venir.texte': 'Ce module arrive plus tard dans le parcours.',
  'etat-ecran.premiere-visite.titre': 'Bienvenue dans le parcours',
  'etat-ecran.premiere-visite.texte':
    'Tout commence par la vidéo du premier module\u00a0: elle est déjà ouverte.',
  'etat-ecran.replay-en-preparation.titre': 'Replay en préparation',
  'etat-ecran.replay-en-preparation.texte':
    "Ce replay est en cours de préparation. Il s'affichera ici quand il sera prêt.",
  'etat-ecran.compte-rendu-depose-en-attente.titre': 'Compte rendu déposé',
  'etat-ecran.compte-rendu-depose-en-attente.texte':
    "Eliott le lira et le corrigera. Rien n'attend sa correction\u00a0: la suite reste ouverte.",
  'etat-ecran.lecteur-muet.titre': 'Le lecteur ne répond pas',
  'etat-ecran.lecteur-muet.texte': "La vidéo ne s'est pas chargée. Recharge la page quand tu veux.",
  'etat-ecran.reponse-a-venir.titre': 'Réponse à venir',
  'etat-ecran.reponse-a-venir.texte':
    "Ta réponse est enregistrée. L'accompagnement te répondra ici.",
  'etat-ecran.etape-fermee.titre': 'Étape fermée',
  'carte.bloc.definition': 'Définition',
  'carte.bloc.analogie': 'Pour te le représenter',
  'carte.bloc.piege': 'Le piège',
  'carte.bloc.hors-perimetre': 'Hors de ce cours',
  'carte.bloc.checklist': 'À vérifier',
  'carte.bloc.exercice': 'Exercice',
  'carte.bloc.exercice-court': 'Exercice court',
  'carte.bloc.question-libre': 'Question libre',
  'carte.bloc.auto-eval': 'Auto-évaluation',
  'carte.citation.attribution': 'Eliott, dans la vidéo, à {temps}',
  'carte.reponse.label': 'Ta réponse',
  'carte.envoyer': 'Envoyer',
  'carte.envoi.en-cours': 'Envoi en cours',
  'carte.exercice.enregistre': "C'est noté\u00a0: tu as répondu à cet exercice.",
  'carte.question-libre.enregistree': 'Ta réponse a été enregistrée.',
  'carte.auto-eval.legende': 'Où en es-tu sur cet objectif\u202f?',
  'carte.auto-eval.je-sais-le-faire': 'Je sais le faire',
  'carte.auto-eval.pas-encore': 'Pas encore',
  'carte.auto-eval.je-ne-sais-pas': 'Je ne sais pas',
  'carte.auto-eval.enregistree': "C'est noté.",
  'carte.test.enregistre':
    "Tentative enregistrée. L'étape suivante s'ouvre, même avec des réponses à revoir.",
  'carte.test.juste': 'Juste',
  'carte.test.a-revoir': 'À revoir',
  'carte.erreur.reponse-vide': "Écris ta réponse avant d'envoyer.",
  'carte.erreur.choix-vide': "Choisis une réponse avant d'envoyer.",
  'carte.erreur.test-incomplet': "Réponds à chaque question avant d'envoyer.",
  'carte.erreur.invalide': "Cet envoi n'a pas été accepté. Recharge la page, puis réessaie.",
  'carte.erreur.item-inconnu': "Cette question n'existe plus. Recharge la page.",
  'carte.erreur.deja-repondu': 'Tu as déjà répondu à cette question.',
  'carte.erreur.inconnue': "L'envoi n'a pas abouti. Réessaie dans un moment.",
  // Declared viewing, immediate correction of REGLES §8 quinquies ③.
  'visionnage.declarer': "J'ai déjà vu cette vidéo",
  'visionnage.question.legende': 'Une question sur la vidéo, pour valider cette étape',
  // His certitude on a single question (three buttons in place of « Valider ») or
  // on each question of the test, the one line after a correction (two cases only), the reason he may give a mistake.
  'certitude.question': 'À quel point en es-tu sûr\u202f?',
  'certitude.devine': 'Je devine',
  'certitude.plutot': 'Plutôt sûr',
  'certitude.certain': 'Certain',
  'certitude.apres.certain-faux':
    "Tu étais certain\u00a0: c'est justement l'erreur la plus utile à comprendre.",
  'certitude.apres.devine-retour':
    'Tu as vu juste en devinant\u00a0: une question sur ce point reviendra plus tard, pour que ce soit sûr.',
  'certitude.apres.devine': "Tu as vu juste en devinant\u00a0: ce point n'est pas encore sûr.",
  'raison.question': "Si tu veux\u00a0: selon toi, qu'est-ce qui s'est passé\u202f?",
  'raison.oublie': 'Oublié',
  'raison.pas-repere': 'Pas repéré',
  'raison.trop-vite': 'Trop vite',
  'raison.pas-d-accord': "Pas d'accord",
  'raison.pas-compris': 'Pas compris',
  'visionnage.reussie': "C'est validé\u00a0: l'étape suivante est ouverte.",
  'visionnage.a-revoir': 'Pas tout à fait. Revois le passage indiqué, puis réessaie quand tu veux.',
  // The second part of a two-part video validated: the step is not done yet.
  'visionnage.partie-validee': "C'est validé pour cette partie de la vidéo.",
  // The module opening (REGLES: what you will know how to do, his quoted sentence, the question before).
  'ouverture.objectifs': 'Ce que tu sauras faire',
  'ouverture.citation.temps': 'Dans la vidéo, à {temps}',
  'ouverture.avant.passer': 'Passer cette question',
  'ouverture.avant.passee': 'Question passée.',
  // Product decision: under the module's first free field, once: the duration and
  // the way to erase are those of the privacy text, section 9 (`preavis-formation.ts`) ; who reads is `qui-lit.phrase`.
  'ouverture.avant.garde':
    "C'est gardé tant que ton compte existe. Pour effacer une réponse, écris à fxeliott@fxmily.fr. Parle de ton trading, pas de ta santé.",
  'ouverture.avant.garde-lien': "Ce que l'app garde",
  'auto-evaluation.ranger': 'Ranger mon auto-évaluation',
  'auto-evaluation.manquant': 'Choisis une réponse pour chaque objectif.',
  'auto-evaluation.rangee': 'Ton auto-évaluation est rangée.',
  'etape.continuer': 'Continuer',
  'avant-test.surtitre': 'Avant la vidéo',
  'avant-test.titre': "D'où tu pars",
  'avant-test.texte':
    "Quatre questions sur ce que tu vas apprendre. Pas de note, rien ne compte\u00a0: réponds comme tu le sens. Te tromper ici t'aide à retenir la suite. À la fin du module, tu verras ton avant à côté de ton après.",
  'avant-test.passer': 'Passer',
  'avant-test.compteur': 'Question {n} sur {total}',
  'avant-test.fin': "C'est noté. Tu retrouveras ces questions à la fin du module.",
  'avant-apres.titre': 'Ton avant, ton après',
  'avant-apres.avant': 'Avant la vidéo',
  'avant-apres.apres': 'Au test',
  'avant-apres.juste': 'Juste',
  'avant-apres.pas-encore': 'Pas encore',
  'etape.continuer-vers': 'Continuer\u00a0: {etape}',
  'test.valider': 'Valider mes réponses',
  'test.manquant': 'Pour chaque question, choisis une réponse, puis dis à quel point tu en es sûr.',
  'test.envoye': "Réponses enregistrées. Si tes corrections ne s'affichent pas, recharge la page.",
  'test.corrections': 'Tes réponses, corrigées',
  // Each correction keeps the number of its question in the test ; above them, how many to see
  // again and how many right, said plainly, without praise.
  'test.corrections.numero': 'Question {numero}',
  'test.compte': '{aRevoir} à revoir, {justes}',
  'test.compte.justes': '{n} justes',
  'test.compte.une-juste': '1 juste',
  'test.compte.a-revoir': '{n} à revoir',
  'test.compte.rien': 'Rien à revoir, tout est juste',
  // The mirror of the test, drawn under the count: its one caption, then the name of the
  // figure for a screen reader, level by level, with the names of the buttons and the numbers.
  'test.calibrage.legende':
    'La ligne droite, en bleu\u00a0: ce que ta certitude annonçait. Plus une ligne tombe, plus tu étais sûr à tort.',
  'test.calibrage.niveau': '{nom}\u00a0: {justes} sur {n}.',
  // The fold of a right answer without an explanation: it holds the right answer, it never promises an explanation.
  'test.repli.reponse': 'Voir la bonne réponse',
  'test.repli.reponse-fermer': 'Replier la bonne réponse',
  'miroir.titre': 'Ton miroir',
  // What the image of a strong moment says, for a screen reader.
  // Draft wording, written for review: the drawing is a blue line that enters a calm water.
  'moment.carte-8': 'Un fil bleu entre dans une eau calme.',
  'moment.miroir': 'Ton avant et ton après, côte à côte, sans note.',
  // « Un passé, vingt avenirs », the exercise of card 7 (vingt-avenirs.tsx).
  'graphique.titre': 'Un passé, vingt avenirs',
  'graphique.construit':
    "Un graphique d'entraînement construit pour l'exercice, le même pour tous, pas des données de marché.",
  'graphique.nom': "Graphique d'entraînement en bougies, avec ton plan en bleu",
  'graphique.charge': 'Le graphique se prépare.',
  'graphique.erreur': "Le graphique n'a pas pu se charger.",
  'graphique.recommencer': 'Recommencer',
  'graphique.plan':
    "Voici le plan, posé avant d'entrer. La zone où les acheteurs sont déjà intervenus, l'entrée après la bougie qui s'engage, le stop sous la zone, l'objectif au sommet de la poussée.",
  'graphique.prediction': "Selon toi, la suite touche d'abord\u00a0:",
  'graphique.prediction.objectif': "L'objectif",
  'graphique.prediction.stop': 'Le stop',
  'graphique.rejeu.debut':
    'Tu rejoues la suite, une bougie à la fois. Le plan ne bouge plus, il a été écrit avant.',
  'graphique.suivante': 'Bougie suivante',
  'graphique.rejeu': 'Bougie {n} de la suite.',
  'graphique.rejeu.haut': 'Le prix est au-dessus de ton entrée.',
  'graphique.rejeu.bas': 'Le prix est sous ton entrée, plus près de ton stop que de ton objectif.',
  'graphique.stop': 'Le prix a touché ton stop. Perte.',
  'graphique.question': "Alors, c'était une mauvaise décision\u202f?",
  'graphique.vingt': 'Voir vingt avenirs',
  'graphique.vingt.texte':
    "Le même passé, le même plan, au même endroit. Certains avenirs touchent ton objectif, d'autres ton stop.",
  'graphique.vingt.lecon':
    'Ta décision était la même à chaque fois. Un résultat ne juge pas ta décision\u00a0: ton plan, si.',
  // GRAPHIQUE-2: why fewer futures reach the objective, without a figure.
  'graphique.vingt.distance':
    "Ton objectif est plus loin de ton entrée que ton stop\u00a0: c'est pour ça qu'il est touché moins souvent.",
  'graphique.prediction.retour': 'Ta prédiction ne jugeait pas ta décision. Le résultat non plus.',
  'graphique.case.nom': 'La case de la grille',
  'graphique.case.decision': 'Décision',
  'graphique.case.bonne': 'Bonne',
  'graphique.case.resultat': 'Résultat',
  'graphique.case.perte': 'Perte',
  'graphique.case.verdict': 'Verdict',
  'graphique.case.refais': 'Refais pareil',
  'graphique.mot.zone': 'Zone',
  'graphique.mot.entree': 'Entrée',
  'graphique.mot.stop': 'Stop',
  'graphique.mot.objectif': 'Objectif',
  // The licence of the chart library: its NOTICE, exactly, and a link to its maker (README « License », v5.2.1).
  'graphique.credit': 'TradingView Lightweight Charts™ Copyright (с) 2025 TradingView, Inc.',
  'graphique.credit.lien': 'tradingview.com',
  'graphique.credit.onglet': "(s'ouvre dans un nouvel onglet)",
  'graphique.credit.licence': 'Licence Apache 2.0',
  // Product decision: the one name of the signature for a screen reader.
  'marque.nom': 'Fxmily',
  'miroir.avant': 'Au début du module',
  'miroir.apres': 'Maintenant',
  'miroir.absent': 'Pas de réponse rangée.',
  'miroir.auto-evaluation': 'Ce que tu sais faire, selon toi',
  'miroir.si-alors.titre': 'Pour ta prochaine séance',
  'miroir.si-alors.question':
    'Écris une phrase pour ta prochaine séance, qui commence par si et continue par alors.',
  // Product decision: the test of the disappearance lived, if he wants, not only imagined (card 8).
  'miroir.si-alors.seul':
    "Si tu veux, fais cette séance seul, sans suivre Eliott en direct ni l'analyse de personne\u00a0: après ta séance, tu pourras dire dans la formation ce qui t'a manqué.",
  'miroir.rappel.titre': 'Ce que tu as vu seul sur ton graphique',
  'miroir.lettre.titre': 'Pour toi, dans quelques mois',
  'miroir.lettre.question': 'Écris une phrase que tu veux te dire dans quelques mois.',
  // Product decision: only the member and the admin of the formation read it, and the screen
  // says so. It used to end « l'IA non », against a `qui-lit.phrase` that said an AI read the rest: the entry no
  // longer announces an AI, so this line says who reads in the same words as the entry.
  'miroir.lettre.aide':
    'Facultatif. Tu reliras cette phrase à la fin de la formation. Eliott peut la lire, aucun autre membre ne la voit.',
  'miroir.lettre.gardee':
    'Ta phrase est gardée. Tu la reliras à la fin de la formation. Eliott peut la lire, aucun autre membre ne la voit.',
  'miroir.suite': 'La suite',
  // The end of a module whose next one is not published yet.
  'miroir.retour-formation': 'Revenir à la formation',
  // No promise without a mechanism (nothing writes to a member when a module is published).
  'miroir.module-arrive':
    "Le module {n} arrive\u00a0: il apparaîtra dans la formation dès qu'il est disponible.",
  // The TradingView link beside card 8, optional.
  'carte.lien.libelle': 'Le lien de ton graphique TradingView (facultatif)',
  'carte.lien.aide':
    "Colle le lien de partage de ton graphique\u00a0: à la fin des modules 2 et 4, tu le reverras à côté de ta réponse. Pas encore sur TradingView\u202f? Laisse la case vide, le module 2 t'aidera à le régler.",
  'carte.lien.invalide':
    "Ce lien n'est pas un lien de partage TradingView valide. Colle le lien tel que TradingView te le donne, ou laisse la case vide.",
  'carte.lien.question': 'Le lien de ton graphique TradingView',
  'carte.test.bonne-reponse': 'La bonne réponse',
  'carte.test.revoir-a': 'À revoir dans la vidéo, à {temps}.',
  // Every visible label of the module 1 schemas: two to five words, no digit.
  'schema.argent-objectif-consequence.depart': 'Le même point de départ',
  'schema.argent-objectif-consequence.but.titre': "L'argent comme but",
  'schema.argent-objectif-consequence.but.viser': 'Viser un montant',
  'schema.argent-objectif-consequence.but.forcer': 'Forcer les entrées',
  'schema.argent-objectif-consequence.but.sauter': 'Sauter la routine',
  'schema.argent-objectif-consequence.but.impasse': 'Une impasse',
  'schema.argent-objectif-consequence.effet.titre': "L'argent comme effet",
  'schema.argent-objectif-consequence.effet.matin': 'Le travail du matin',
  'schema.argent-objectif-consequence.effet.decisions': 'Des décisions tenues',
  'schema.argent-objectif-consequence.effet.relecture': 'La séance relue',
  'schema.argent-objectif-consequence.effet.resultat': 'Le résultat au bout',
  'schema.placement-ou-activite.placement.titre': 'Un placement',
  'schema.placement-ou-activite.placement.capital': 'Un capital confié',
  'schema.placement-ou-activite.placement.temps': 'Le temps passe',
  'schema.placement-ou-activite.placement.sans-geste': 'Sans aucun geste',
  'schema.placement-ou-activite.activite.titre': 'Une activité',
  'schema.placement-ou-activite.activite.preparer': 'Préparer ta séance',
  'schema.placement-ou-activite.activite.decider': 'Décider ton entrée',
  'schema.placement-ou-activite.activite.gerer': 'Gérer ta position',
  'schema.placement-ou-activite.activite.relire': 'Relire ta séance',
  'schema.placement-ou-activite.activite.porte-par-toi': 'Porté par toi',
  'schema.processus-et-issue.issue-favorable': 'Issue favorable',
  'schema.processus-et-issue.issue-defavorable': 'Issue défavorable',
  'schema.processus-et-issue.plan-respecte': 'Plan respecté',
  'schema.processus-et-issue.plan-non-respecte': 'Plan non respecté',
  'schema.processus-et-issue.case.tenu-favorable': 'Processus tenu',
  'schema.processus-et-issue.case.tenu-defavorable': "Tenu malgré l'issue",
  'schema.processus-et-issue.case.ecart-favorable': 'Écart masqué',
  'schema.processus-et-issue.case.ecart-defavorable': 'Écart visible',
  'schema.processus-et-issue.case-trompeuse': 'Case trompeuse',
  // A step whose bank is empty, absent or retired is named, never mute.
  'visionnage.indisponible':
    "La question qui valide cette étape n'est pas disponible pour l'instant.",
  'test.indisponible': "Les questions de cette étape ne sont pas disponibles pour l'instant.",
  // The block of the formation under Accueil: where the member resumes.
  'nav.formation.commencer': 'Commencer',
  'nav.formation.reprendre': 'Reprendre\u00a0· Module\u00a0{n}',
  'nav.formation.revoir': 'Revoir tes modules',
  'nav.formation.revoir.un': 'Revoir le module {n}',
  // The reviews of each member: the block of the Formation page, only when a review is due (never a number, never
  // a date to come) ; then, on the review page, why the question comes back, read from his own answers (the test, the
  // video or a review). `{date}`, `{n}`, `{choix}` and `{question}` are filled at display time.
  'revoir.titre': 'À revoir',
  'revoir.attend': "Ta révision du jour t'attend.",
  'revoir.bouton': 'Revoir',
  'revoir.pourquoi.test':
    "Le {date}, au test du module {n}, tu as choisi « {choix} » à la question « {question} ». Ce n'était pas encore ça\u00a0: on y revient.",
  'revoir.pourquoi.video':
    "Le {date}, pendant la vidéo du module {n}, tu as choisi « {choix} » à la question « {question} ». Ce n'était pas encore ça\u00a0: on y revient.",
  'revoir.pourquoi.revision':
    "Le {date}, à une révision, tu as choisi « {choix} » à la question « {question} ». Ce n'était pas encore ça\u00a0: on y revient.",
  // The fallback when his answer of then is missing, which should not happen.
  'revoir.pourquoi.secours':
    "Le {date}, ta réponse à une question sur ce point n'était pas encore juste\u00a0: on y revient.",
  // A point he knows, checked again.
  'revoir.pourquoi.rappel': 'Le {date}, tu as répondu juste sur ce point. On vérifie que ça tient.',
  // A point found right by guessing, a miss made while certain, its check a week on.
  'revoir.pourquoi.devinee.test':
    'Le {date}, au test du module {n}, tu as choisi « {choix} » à la question « {question} ». Tu as vu juste en devinant\u00a0: on y revient pour que ce soit sûr.',
  'revoir.pourquoi.devinee.video':
    'Le {date}, pendant la vidéo du module {n}, tu as choisi « {choix} » à la question « {question} ». Tu as vu juste en devinant\u00a0: on y revient pour que ce soit sûr.',
  'revoir.pourquoi.devinee.revision':
    'Le {date}, à une révision, tu as choisi « {choix} » à la question « {question} ». Tu as vu juste en devinant\u00a0: on y revient pour que ce soit sûr.',
  'revoir.pourquoi.devinee.secours':
    'Le {date}, sur ce point, tu as vu juste en devinant\u00a0: on y revient pour que ce soit sûr.',
  'revoir.pourquoi.certaine.test':
    "Le {date}, au test du module {n}, tu as choisi « {choix} » à la question « {question} », en étant certain. Ce n'était pas encore ça\u00a0: on y revient.",
  'revoir.pourquoi.certaine.video':
    "Le {date}, pendant la vidéo du module {n}, tu as choisi « {choix} » à la question « {question} », en étant certain. Ce n'était pas encore ça\u00a0: on y revient.",
  'revoir.pourquoi.certaine.revision':
    "Le {date}, à une révision, tu as choisi « {choix} » à la question « {question} », en étant certain. Ce n'était pas encore ça\u00a0: on y revient.",
  'revoir.pourquoi.certaine.secours':
    "Le {date}, sur ce point, tu étais certain d'une réponse pas encore juste\u00a0: on y revient.",
  'revoir.pourquoi.verification.test':
    'Le {date}, au test du module {n}, tu as choisi « {choix} » à la question « {question} », en étant certain. Depuis, tu as répondu juste\u00a0: on vérifie que ça tient.',
  'revoir.pourquoi.verification.video':
    'Le {date}, pendant la vidéo du module {n}, tu as choisi « {choix} » à la question « {question} », en étant certain. Depuis, tu as répondu juste\u00a0: on vérifie que ça tient.',
  'revoir.pourquoi.verification.revision':
    'Le {date}, à une révision, tu as choisi « {choix} » à la question « {question} », en étant certain. Depuis, tu as répondu juste\u00a0: on vérifie que ça tient.',
  'revoir.pourquoi.verification.secours':
    "Le {date}, sur ce point, tu étais certain d'une réponse pas encore juste. Depuis, tu as répondu juste\u00a0: on vérifie que ça tient.",
  // When the point has a single question.
  'revoir.meme-question': "C'est la même question\u00a0: il n'y en a pas d'autre pour l'instant.",
  // The entry screen: the risk statement said once ; texts of the mock-up that was kept.
  'entree.surtitre': 'Ta formation',
  'entree.titre': 'Bienvenue dans le parcours',
  // The original text, and five words added (« quand il en a une », after the product decision
  // on the module opened without its video): draft wording, written for review.
  'entree.texte':
    "Les modules se suivent dans le même ordre pour tout le monde. Dans chacun, tu regardes d'abord toute la vidéo quand il en a une, puis tu lis son cours écrit, chapitre par chapitre.",
  // The ruler of time under a drawing: draft wording, written for review.
  'schema.tenue.regle': 'Fais avancer le dessin',
  'schema.tenue.consigne': 'Tiens la poignée et fais avancer le temps.',
  'entree.commencer': 'Commencer',
  'entree.envoi': 'Un instant',
  'entree.echec': "Ça n'a pas marché. Réessaie dans un moment.",
  'entree.risque.titre': 'Risque et nature de ce contenu',
  'entree.risque.texte':
    "Le trading comporte un risque de perte en capital, qui peut aller jusqu'à sa totalité. Ce que tu trouves ici est de l'éducation générale\u00a0: ni un conseil, ni une recommandation d'investissement.",
  'entree.risque.date': 'Mention du 9 octobre 2026.',
  // Draft wording, written for review. The line under the title of the entry, from the
  // objectives of the open modules in objectifs.ts (no gain, no result promised ; « tu apprends », never « tu sais ») ;
  // the notes of the method on the modules opened without a video (product decision).
  'entree.promesse':
    'Dans cette formation, tu apprends à lire le marché, à écrire ton scénario et ton risque, et à décider avec ton plan, seul.',
  'entree.modules.un':
    '{total} modules sont prévus\u00a0: le premier est disponible, les autres arrivent un par un.',
  'entree.modules.plusieurs':
    '{total} modules sont prévus\u00a0: les {n} premiers sont disponibles, les autres arrivent un par un.',
  'methode.sans-video.un':
    'Module {liste}\u00a0: pas encore de vidéo, il commence par son cours écrit.',
  'methode.sans-video.plusieurs':
    'Modules {liste}\u00a0: pas encore de vidéo, ils commencent par leur cours écrit.',
  // The path drawn from its data, the steps of the module, the states of the screen.
  'duree.minutes': '{m} min',
  'duree.heures': '{h} h {mm}',
  'rail.sans-video': 'Cours écrit, vidéo à venir',
  'rail.ici': 'Tu es ici',
  'rail.duree-videos': '{duree}, {n} vidéos',
  'rail.franchi': 'Franchi',
  'etape.type.videos': 'Les vidéos',
  // Visuel p8 (the promise of each open module, one sentence written from its objectives in objectifs.ts ;
  // the words of the entry, of the module screen and of its player ; French spacing by escapes only).
  'module.independance-education.promesse': 'Juger un trade sur ton plan, jamais sur son résultat.',
  'module.parametres-tradingview.promesse': 'Régler TradingView et poser une alerte sur ta zone.',
  'module.prop-firms.promesse':
    "Calculer ce qu'il te reste avant les limites d'une prop firm, en lisant sa page de règles.",
  'module.comprehension-de-marche.promesse':
    "Lire si le marché continue, se retourne ou s'accumule.",
  'module.analyse-technique-et-gestion.promesse':
    "Écrire ton scénario, ce qui l'invalide et ton risque avant d'entrer.",
  'meta.separateur': '\u00a0· ',
  'rail.resume.un': '{ouverts} module disponible sur {total}\u00a0· {duree} de vidéo',
  'rail.resume.plusieurs': '{ouverts} modules disponibles sur {total}\u00a0· {duree} de vidéo',
  'methode.titre': 'Chaque module, le même chemin',
  'methode.note': "Modules {liste}\u00a0: un compte rendu de replay s'ajoute à la fin.",
  'liste.et': '{a} et {b}',
  'module.position': 'Module {n} sur {t}',
  'module.suivant.titre': 'Module suivant',
  'module.suivant.ouvre': "Il s'ouvre quand tu as franchi ce module.",
  'module.etapes.compte': '{f} sur {t} étapes',
  'lecteur.regarder': 'Regarder la vidéo',
  'lecteur.regarder-partie': 'Regarder la partie {i}',
  'lecteur.revoir': 'Revoir la vidéo',
  'lecteur.revoir-partie': 'Revoir la partie {i}',
  'lecteur.partie': 'Partie {i} sur {n}',
  'lecteur.titre-partie': 'Vidéo du module {n}, partie {i} sur {t}',
  // Visuel p8, step C (the drawing of each open module, computed in code from its objectives in objectifs.ts: its title
  // for a screen reader, its legend in one sentence, the words drawn in it ; none for the modules to come).
  'schema-module.independance-education.titre': 'La grille décision et résultat',
  // Draft wording, written for review. It says what the
  // drawing shows, its candles, his zone now a blue band, and the key cell bordered in blue ; the promise of the module
  // says the lesson, once, beside it.
  'schema-module.independance-education.legende':
    'Sept bougies par case, ta zone en bande bleue\u00a0: la même entrée dans une colonne, la même fin dans une ligne\u202f; la case bordée de bleu est le trade dans ton plan qui touche son stop.',
  // His sentences, word for word: `bonne-perte` and `mauvaise-gain` ; `bonne-gain` and `mauvaise-perte` were written
  // by symmetry.
  'schema-module.independance-education.bonne-gain':
    'Bonne décision, bon résultat\u00a0: refais pareil',
  'schema-module.independance-education.bonne-perte':
    'Bonne décision, mauvais résultat\u00a0: refais pareil',
  'schema-module.independance-education.mauvaise-gain':
    'Mauvaise décision, bon résultat\u00a0: chance, ne recommence pas',
  'schema-module.independance-education.mauvaise-perte':
    'Mauvaise décision, mauvais résultat\u00a0: ne recommence pas',
  // The two axes named outside the grid ; the names of the three levels at the end of
  // their lines in each chart (the detached key and its « Ta zone » gone). The axes are the words of the cahier ; the
  // two details under the columns are new words.
  'schema-module.independance-education.axe-decision': 'Ta décision',
  'schema-module.independance-education.dans': 'Dans ton plan',
  'schema-module.independance-education.dans-detail': 'tu entres dans ta zone',
  'schema-module.independance-education.hors': 'Hors de ton plan',
  'schema-module.independance-education.hors-detail': 'tu cours après une grande bougie',
  'schema-module.independance-education.axe-resultat': 'Le résultat',
  'schema-module.independance-education.gain': 'Gain',
  'schema-module.independance-education.perte': 'Perte',
  'schema-module.independance-education.cle-entree': 'Entrée',
  'schema-module.independance-education.cle-stop': 'Stop',
  'schema-module.independance-education.cle-objectif': 'Objectif',
  'schema-module.parametres-tradingview.titre': 'Une alerte posée sur le niveau de ta zone',
  'schema-module.parametres-tradingview.legende':
    "Ta zone tracée, puis une alerte posée sur son niveau\u00a0: TradingView te prévient quand le prix l'atteint.",
  'schema-module.parametres-tradingview.zone': 'Ta zone',
  'schema-module.parametres-tradingview.alerte': 'Alerte',
  'schema-module.prop-firms.titre': 'Ce qui te reste avant la limite de perte du jour',
  // Draft wording, written for review.
  'schema-module.prop-firms.legende':
    "La limite de perte du jour est une ligne fixe\u00a0: l'écart entre elle et ton equity, positions ouvertes comprises, c'est ce qui te reste.",
  // The dated official rule counts the losses of the open positions (prop-firms/officiel-2026-09-19.json, lines
  // 3035 and 3051 of the content repository: the balance counts closed trades only) ; « ton solde » taught a wider margin.
  // Draft wording, written for review.
  'schema-module.prop-firms.solde': 'Ton equity, positions ouvertes comprises',
  'schema-module.prop-firms.limite': 'Limite de perte du jour',
  'schema-module.prop-firms.reste': 'Ce qui te reste',
  'schema-module.comprehension-de-marche.titre': 'Continuité, retournement, accumulation',
  'schema-module.comprehension-de-marche.legende':
    "Trois contextes à reconnaître sur un graphique\u00a0: le marché continue, se retourne ou s'accumule.",
  'schema-module.comprehension-de-marche.continuite': 'Continuité',
  'schema-module.comprehension-de-marche.retournement': 'Retournement',
  'schema-module.comprehension-de-marche.accumulation': 'Accumulation',
  'schema-module.analyse-technique-et-gestion.titre':
    'La zone H4 dans la zone Daily, puis entrée, stop et objectif',
  'schema-module.analyse-technique-et-gestion.legende':
    "Ta zone H4 se cherche dans ta zone Daily\u202f; ton entrée, ton stop et ton objectif s'écrivent avant d'entrer.",
  'schema-module.analyse-technique-et-gestion.zone-daily': 'Zone Daily',
  'schema-module.analyse-technique-et-gestion.zone-h4': 'Zone H4',
  'schema-module.analyse-technique-et-gestion.entree': 'Entrée',
  'schema-module.analyse-technique-et-gestion.stop': 'Stop',
  'schema-module.analyse-technique-et-gestion.objectif': 'Objectif',
  // What the lock of a closed module of the path says in words, its proof read once.
  // Draft wording, written for review.
  'rail.ferme': "Fermé\u00a0: il s'ouvre quand {preuve}.",
  // Draft wording, written for review. The three tiles of the entry that draw what
  // the member learns to do, each from the real objectives of its module in objectifs.ts (no gain, no figure).
  'promesse.titre': 'Ce que tu apprends à faire',
  'promesse.lire': 'Lire le marché',
  'promesse.ecrire': 'Écrire ton scénario et ton risque',
  'promesse.decider': 'Décider avec ton plan',
  'promesse.invalidation': 'Invalidation',
  // CARTE-ECRAN debut
  // The screen of one card. Draft wording, written for review.
  // No card has a title of its own: each title is read from the card's key or its
  // own sentences, and passes formulesInterdites (cards 4, 5 and 6 take a sentence of the card, not its key).
  'carte.numero': 'Carte {n} sur {total}',
  'carte.revoir': 'Revoir ce passage',
  'carte.revoir.aria': 'Revoir ce passage de la vidéo, à {temps}',
  'carte.temps.aria': 'Rouvrir la vidéo à {temps}',
  'carte.temps.autre-seance': "Rouvrir l'autre séance à {temps}",
  'carte.temps.autres': 'Autres moments\u00a0:',
  'carte.citation.auteur': 'Eliott',
  'carte.citation.autre-seance': "Eliott, lors d'une autre séance",
  'carte.analogie.libelle': 'Une image pour comprendre',
  'carte.a-completer': 'à compléter par Eliott',
  'carte.question.libelle': 'Ta réponse',
  'carte.question.sans-montant': 'Sans montant',
  'carte.question.sans-trade': "Pas encore de trade réel\u202f? Prends l'exemple ci-dessus.",
  'carte.question.placeholder': 'Écris ici, avec tes mots.',
  'carte.question.brouillon': 'Gardé dans cet onglet',
  'carte.question.repondre': "J'ai répondu",
  'carte.question.envoi': 'Envoi en cours',
  'carte.question.envoyee': 'Réponse enregistrée.',
  'carte.question.deja':
    "Une réponse était déjà enregistrée pour cette question. C'est elle qui est gardée.",
  'carte.question.franchie': 'Franchi',
  'carte.question.erreur': "Ta réponse n'est pas partie. Ton texte reste ici.",
  // A send over the bound of free texts (20 in a burst, then one every 30 seconds). Proposed wording.
  'carte.question.limite':
    "Trop d'envois d'un coup, ta réponse n'est pas partie. Ton texte reste ici. Souffle trente secondes, puis renvoie-la.",
  'carte.question.reessayer': 'Réessayer',
  'carte.question.perimee':
    'Cette carte a changé depuis son ouverture. Recharge la page, ton texte reste ici.',
  'carte.question.recharger': 'Recharger la page',
  // The notice of the recovery when a page never came alive (reprise-avant-hydratation).
  'reprise.avis':
    "La page ne s'est pas chargée en entier, rien n'a été envoyé. Recharge la page pour continuer.",
  'carte.aide.titre': 'Si tu traverses un moment difficile',
  // Checked against the official pages (3114.fr, sosamitie.org, suicide-ecoute.fr, sante.fr): the sentence says only
  // what the three lines all hold. One is free (its own row says so), one says « confidentiel », two say « anonyme ».
  'carte.aide.texte': "Ces lignes d'écoute répondent jour et nuit, tous les jours.",
  // The two verbs are for a screen reader only: each sits before its row's own number and words.
  'carte.aide.appeler': 'Appeler le',
  'carte.aide.ecrire': 'Écrire au',
  'carte.aide.urgence': 'Danger immédiat',
  'carte.aide.urgence.15': 'Urgence médicale (SAMU)',
  'carte.aide.urgence.112': 'Urgences',
  'carte.aide.urgence.114': 'Par SMS, si tu ne peux pas parler ou entendre',
  'carte.aide.pays':
    "Ces numéros sont ceux de la France. Le 112 répond dans toute l'Union européenne.",
  'carte.suivante': 'Carte suivante',
  'carte.fin': 'Fin du module',
  'carte.fin.retour': 'Retour au parcours',
  'carte.schema.en-construction': 'Schéma en construction',
  'carte.schema.rejouer': 'Rejouer',
  'carte.repli.ouvrir': "Lire l'explication",
  'carte.repli.fermer': "Replier l'explication",
  'carte.simulateur.en-construction': 'Simulateur en construction',
  'carte.titre.pour-l-argent-tu-vas-perdre': "Venir pour l'argent",
  'carte.titre.ou-tu-en-es-reellement': 'Où tu en\u00a0es réellement',
  'carte.titre.objectif-chiffre-et-besoin': "L'objectif chiffré en argent, et le besoin",
  'carte.titre.le-trading-n-est-pas-passif': 'Le plus gros mensonge du secteur',
  'carte.titre.le-copy-trading-les-signaux': "Copier, c'est encore pratiquer",
  'carte.titre.le-revenu-passif-existe': "Perdre n'est pas une fatalité",
  'carte.titre.la-regularite-bat-l-intensite': "Les chantiers\u00a0: la régularité bat l'intensité",
  'carte.titre.l-independance': "L'indépendance",
  'carte.titre.fxmily-passee-a-la-grille': 'Fxmily passée à la grille',
  // CARTE-ECRAN fin
  // CARTE-SCHEMAS debut
  // The words of the drawn
  // schemas and of the simulator, once written in carte/schemas/<id>.copy.ts, now here (one source).
  // analogie-carte-3
  'schema.analogie-carte-3.ventes': 'ventes',
  'schema.analogie-carte-3.vendre': 'ce trimestre',
  'schema.analogie-carte-3.produit': 'un meilleur produit',
  'schema.analogie-carte-3.trois-mois': 'trois mois',
  'schema.analogie-carte-3.cinq-ans': 'cinq ans',
  'schema.analogie-carte-3.description': `Dessin des deux réunions\u00a0: les ventes partent du même point. La courbe de la première, «\u00a0ce trimestre\u00a0», monte pendant trois mois, puis tombe sous son départ sur cinq ans\u202f; celle de la seconde, «\u00a0un meilleur produit\u00a0», monte lentement et continue de monter\u00a0: les ventes suivent la qualité.`,
  // ce-qui-peut-partir
  'schema.ce-qui-peut-partir.titre': 'Ce qui peut partir, ce qui reste',
  // celui-qui-a-analyse-et-toi
  'schema.celui-qui-a-analyse-et-toi.correction': 'correction',
  'schema.celui-qui-a-analyse-et-toi.reprise': 'reprise',
  'schema.celui-qui-a-analyse-et-toi.moins-un': 'moins 1\u00a0%',
  'schema.celui-qui-a-analyse-et-toi.ventre': 'ton ventre',
  'schema.celui-qui-a-analyse-et-toi.coupe': 'tu coupes tout',
  // cinq-profils
  'schema.cinq-profils.titre': 'Cinq profils',
  'schema.cinq-profils.consigne': "Touche un profil pour voir ce qu'il fait vraiment.",
  // deux-facons-de-juger-une-perte
  'schema.deux-facons-de-juger-une-perte.titre': 'Deux façons de juger une perte',
  'schema.deux-facons-de-juger-une-perte.racine': 'Une perte',
  // fait-carte-6
  'schema.fait-carte-6.question': `Sur 100 comptes de particuliers, combien perdent de l'argent, selon toi\u202f?`,
  'schema.fait-carte-6.consigne':
    "Touche la grille ou écris ton estimation. Te tromper fait partie de l'exercice.",
  'schema.fait-carte-6.champ': 'Ton estimation',
  'schema.fait-carte-6.sur-100': 'sur 100',
  'schema.fait-carte-6.voir': 'Voir la réponse',
  'schema.fait-carte-6.fait':
    "Sur 100 comptes de particuliers en CFD, de 74 à 89 perdaient de l'argent.",
  'schema.fait-carte-6.source': 'ESMA, 2018',
  'schema.fait-carte-6.estimation': `Ton estimation\u00a0: {n} sur 100.`,
  'schema.fait-carte-6.refaire': "Refaire l'estimation",
  // la-chaine-du-besoin
  'schema.la-chaine-du-besoin.titre': 'La chaîne du besoin',
  'schema.la-chaine-du-besoin.suite': `Et ensuite\u202f?`,
  // la-grille-des-dix-questions
  'schema.la-grille-des-dix-questions.titre': 'Les dix questions',
  // placement-ou-trading
  'schema.placement-ou-trading.titre': 'Placement ou trading',
  'schema.placement-ou-trading.ton-capital': 'ton capital',
  'schema.placement-ou-trading.le-temps': 'le temps',
  'schema.placement-ou-trading.banques': 'banques',
  'schema.placement-ou-trading.fonds': 'fonds',
  'schema.placement-ou-trading.algorithmes': 'algo\u00adrithmes',
  'schema.placement-ou-trading.pros': 'pros',
  'schema.placement-ou-trading.toi': 'toi',
  'schema.placement-ou-trading.dessin-placement': `Dessin\u00a0: ton capital, confié au temps, avance sans que tu y touches.`,
  'schema.placement-ou-trading.dessin-trading': `Dessin\u00a0: toi, le plus petit. Les banques, les fonds, les algorithmes et les pros, bien plus gros que toi, se resserrent sur toi.`,
  // quatre-cases
  'schema.quatre-cases.titre': 'Les quatre cases',
  'schema.quatre-cases.axe-decision': 'Ta décision',
  'schema.quatre-cases.consigne':
    'Ton dernier gagnant va sur la ligne du haut, ton dernier perdant sur celle du bas\u00a0: touche la case de ta décision.',
  'schema.quatre-cases.gagnant': 'Dernier gagnant',
  'schema.quatre-cases.perdant': 'Dernier perdant',
  'schema.quatre-cases.ensuite': 'Rangés. Dis pourquoi juste en dessous.',
  // simulateur-risque
  'simulateur.libelle': 'Simulateur',
  'simulateur.titre.serie': 'Les séries de pertes, avec ton risque',
  'simulateur.titre.double': 'La même taille, ou doubler après une perte',
  'simulateur.systeme.titre': 'Un système imaginaire',
  'simulateur.systeme.texte':
    "Il est réglé pour gagner un peu à long terme. Ce n'est pas un système à suivre\u00a0: le tien, tu ne connais pas encore son avantage.",
  'simulateur.systeme.gagnants': 'Trades gagnants',
  'simulateur.systeme.gagnants.valeur': '1 sur 2',
  'simulateur.systeme.gain': 'Un gain vaut',
  'simulateur.systeme.gain.valeur': '{gain} fois une perte',
  'simulateur.systeme.trades': 'Par parcours',
  'simulateur.systeme.trades.valeur': '{nombreDeTrades} trades',
  'simulateur.risque.libelle': 'Ton risque par trade',
  'simulateur.risque.aide': 'En pour cent du compte, entre 0,1 et 25.',
  'simulateur.risque.hors-bornes': 'Écris un nombre entre 0,1 et 25.',
  'simulateur.risque.illisible': 'Écris un nombre, par exemple avec une virgule.',
  'simulateur.risque.vide': "Écris d'abord ton risque.",
  'simulateur.prediction.libelle': 'Avant de jouer, si tu veux',
  'simulateur.prediction.question':
    'Au pire, combien de pertes de suite sur {nombreDeTrades} trades\u202f?',
  'simulateur.mode.libelle': 'Après une perte',
  'simulateur.mode.fixe': 'Je garde la même taille',
  'simulateur.mode.double': 'Je double',
  'simulateur.jouer': 'Jouer',
  'simulateur.pause': 'Pause',
  'simulateur.reprendre': 'Reprendre',
  'simulateur.aller-au-resultat': 'Aller au résultat',
  'simulateur.rejouer': 'Rejouer',
  'simulateur.rejouer.aide': "Un autre parcours, d'autres trades.",
  'simulateur.memes-trades': 'Les mêmes trades, seule ta règle change.',
  'simulateur.graphe.aria': 'Ton compte, trade après trade',
  'simulateur.graphe.depart': 'Départ',
  'simulateur.graphe.avancement': 'Trade {n} sur {total}',
  'simulateur.graphe.serie': '{n} {pertes} de suite',
  'simulateur.graphe.baisse': 'Pire baisse',
  'simulateur.graphe.vide': 'Compte vidé',
  'simulateur.legende.fixe': 'La même taille',
  'simulateur.legende.double': 'En doublant',
  'simulateur.resultat.serie': 'Plus longue série de pertes',
  'simulateur.resultat.serie.valeur': '{n} de suite',
  'simulateur.resultat.baisse': 'Pire baisse',
  'simulateur.resultat.vide': 'Vidé au trade {n}',
  'simulateur.prediction.retour': 'Tu avais prévu {p} {pertes} de suite. Ce parcours en a {n}.',
  'simulateur.prediction.frequence':
    'Sur 100 parcours de ce système, environ {k} contiennent une série de {p} {pertes} de suite ou plus.',
  'simulateur.mot.perte': 'perte',
  'simulateur.mot.pertes': 'pertes',
  'simulateur.cases.titre': 'Relié aux quatre cases',
  'simulateur.cases.cout': 'Perte de la taille prévue\u00a0: un coût du système',
  'simulateur.cases.ecart': 'Trade doublé\u00a0: un écart à ta règle',
  'simulateur.cases.compte': '{n} sur ce parcours',
  'simulateur.cent.titre': 'Sur 100 parcours de ce système',
  'simulateur.cent.texte':
    'Chaque point est un parcours de {nombreDeTrades} trades, placé selon sa pire baisse. Le tien est en bleu.',
  'simulateur.cent.axe.20': '20\u00a0%',
  'simulateur.cent.axe.moitie': 'Moitié',
  'simulateur.cent.axe.vide': 'Compte vidé',
  'simulateur.cent.baisse20': '{k} sur 100 passent par une baisse de 20\u00a0% ou plus.',
  'simulateur.cent.moitie': '{k} sur 100 passent par une baisse de moitié ou plus.',
  'simulateur.cent.vides': 'En doublant après une perte\u00a0: {k} comptes vidés sur 100.',
  'simulateur.apercu': 'Après ton choix',
  'simulateur.cent.ouvrir': 'Voir les 100 parcours',
  'simulateur.cent.fermer': 'Replier les 100 parcours',
  'simulateur.avertissement': 'Une simulation\u00a0: elle ne prédit rien de ton compte.',
  'simulateur.sr.parcours':
    'Avec {risque} de risque par trade, ce parcours de {nombreDeTrades} trades a une plus longue série de {n} {pertes} de suite et une pire baisse de {baisse}.',
  'simulateur.sr.double':
    'En doublant après une perte, sur les mêmes trades\u00a0: une pire baisse de {baisse}.',
  'simulateur.sr.double-vide':
    'En doublant après une perte, sur les mêmes trades\u00a0: le compte est vidé au trade {n}.',
  'simulateur.sr.cent':
    'Sur 100 parcours de ce système, {b20} passent par une baisse de 20\u00a0% ou plus et {b50} par une baisse de moitié ou plus\u202f; en doublant après une perte, {vides} comptes vidés.',
  // CARTE-SCHEMAS fin
  // A2B debut : after « Pas compris », the card that teaches the notion of the question (the words the app already
  // uses for « Relire ta seance »).
  'raison.relire-carte': 'Relire la carte\u00a0: {titre}',
  // A2B fin
  // B9 debut : the line above the video of the second module (the two
  // averages leave the course, the video still shows them ; French spacing by escapes only).
  'module.parametres-tradingview.avant-video':
    "Dans cette vidéo, de 11:30 à 13:44, il ajoute deux moyennes, les EMA 50 et 200. Il ne s'en sert plus\u00a0: tu peux passer ce moment.",
  // B9 fin
  // CONTROLE-M1 debut: the check at the end of a module and its estimated length.
  'controle.titre': 'Ce que tu sais faire, selon tes réponses',
  'controle.acquis': 'Acquis',
  'controle.certitude': 'Tu as dit «\u00a0Certain\u00a0» {n} fois. Tu avais raison {m} fois.',
  'module.duree-estimee': 'Environ {duree} en tout\u00a0: la vidéo, la lecture et les questions.',
  // CONTROLE-M1 fin
  // Tes maîtrises: the names and the proof sentences ; filled by the screens of the page « Tes maîtrises ».
  'maitrises.titre': 'Tes maîtrises',
  'maitrises.famille.le-cadre': 'Le cadre',
  'maitrises.famille.la-preparation': 'La préparation',
  'maitrises.famille.le-risque-et-le-compte': 'Le risque et le compte',
  'maitrises.famille.la-lecture-du-marche': 'La lecture du marché',
  'maitrises.famille.le-biais': 'Le biais',
  'maitrises.famille.les-zones-et-l-entree': "Les zones et l'entrée",
  'maitrises.famille.le-plan-et-la-gestion': 'Le plan et la gestion',
  'maitrises.famille.la-correction': 'La correction',
  'maitrises.palier.1': 'Acquis',
  'maitrises.palier.2': 'Ancré',
  'maitrises.palier.3': 'Appliqué',
  'maitrises.palier.4': 'Tenu',
  'maitrises.palier.5': 'Défendu',
  'maitrises.palier.1.regle':
    'Chaque objectif de la famille est acquis à ton test, sans «\u00a0Je devine\u00a0».',
  'maitrises.palier.2.regle':
    'Chaque notion de la famille est juste à une révision, sans «\u00a0Je devine\u00a0», hors questions oui ou non, au moins 21 jours après le palier Acquis.',
  'maitrises.palier.apres': 'Après la formation',
  'maitrises.niveau.titre': 'Ton niveau',
  'maitrises.niveau.aucun': 'Pas encore de niveau',
  'maitrises.niveau.installe': 'Installé',
  'maitrises.niveau.lecteur-de-marche': 'Lecteur de marché',
  'maitrises.niveau.redacteur-de-plans': 'Rédacteur de plans',
  'maitrises.niveau.praticien-du-replay': 'Praticien du replay',
  'maitrises.niveau.praticien-en-seance': 'Praticien en séance',
  'maitrises.niveau.responsable-de-ses-comptes': 'Responsable de ses comptes',
  'maitrises.niveau.independant': 'Indépendant',
  'maitrises.niveau.sommet': 'Le sommet, Indépendant, se gagne des mois après le cours.',
  'maitrises.badges': 'Badges',
  'maitrises.badge.certitude-juste': 'Certitude juste',
  'maitrises.badge.certitude-juste.preuve':
    'quand tu as dit «\u00a0Certain\u00a0», tu avais raison au moins 18 fois sur les 20 dernières.',
  'maitrises.badge.certitude-juste.demande':
    'Dire «\u00a0Certain\u00a0» au moins 20 fois, et avoir raison au moins 18 fois sur les 20 dernières.',
  'maitrises.badge.erreur-localisee': 'Erreur localisée',
  'maitrises.badge.erreur-localisee.preuve':
    'sur trois notions, tu as écrit pourquoi ta réponse était fausse, puis tu les as acquises.',
  'maitrises.badge.erreur-localisee.demande':
    'Sur trois notions, écrire pourquoi ta réponse était fausse, puis les acquérir.',
  'maitrises.badge.regard-neuf': 'Regard neuf',
  'maitrises.badge.regard-neuf.preuve':
    'quinze questions sur un cas jamais vu, justes du premier coup, dans trois modules.',
  'maitrises.badge.regard-neuf.demande':
    'Quinze questions sur un cas jamais vu, justes du premier coup, dans au moins trois modules.',
  'maitrises.palier.1.preuve': 'chaque objectif de la famille acquis à ton test.',
  'maitrises.palier.2.preuve': 'chaque notion de la famille juste à une révision, 21 jours après.',
  'maitrises.niveau.preuve': 'les paliers que ce niveau demande.',
  'maitrises.gagne': 'Gagné le {date}, par\u00a0: {preuve}',
  'maitrises.pied':
    "Tout se calcule sur tes réponses. Rien n'est comparé aux autres membres. Un niveau gagné ne se perd jamais.",
  'maitrises.familles': 'Familles',
  'maitrises.route': 'Les sept niveaux',
  'maitrises.route.atteint': 'Atteint le {date}',
  'maitrises.route.actuel': 'Ton niveau, atteint le {date}',
  'maitrises.route.pas-encore': 'Pas encore',
  'maitrises.prochaine': 'Prochaine étape, {niveau}\u00a0: il te reste {reste}.',
  'maitrises.reste.un': 'une famille à {verbe} ({liste})',
  'maitrises.reste.plusieurs': '{n} familles à {verbe} ({liste})',
  'maitrises.reste.et': ' et ',
  'maitrises.verbe.1': 'acquérir',
  'maitrises.verbe.2': 'ancrer',
  'maitrises.capture.une':
    'la famille {liste} se gagne avec tes captures, quand elles arrivent dans la formation',
  'maitrises.capture.plusieurs':
    'les familles {liste} se gagnent avec tes captures, quand elles arrivent dans la formation',
  'maitrises.prochaine.capture': 'Prochaine étape, {niveau}\u00a0: {capture}.',
  'maitrises.prochaine.avec-capture':
    'Prochaine étape, {niveau}\u00a0: il te reste {reste}, et {capture}.',
  'maitrises.famille.capture': 'Se gagne avec tes captures, quand elles arrivent dans la formation',
  'maitrises.palier.capture':
    'Cette famille se gagne avec tes captures, quand elles arrivent dans la formation.',
  'maitrises.route.capture':
    'Pas encore. Se gagne avec tes captures, quand elles arrivent dans la formation.',
  'maitrises.revisions-arretees':
    'Tes révisions sont arrêtées\u00a0: le palier Ancré attend que tu les reprennes.',
  'maitrises.famille.etat': '{palier} le {date}',
  'maitrises.famille.pas-encore': 'Pas encore acquise',
  'maitrises.famille.jamais': 'Pas encore travaillée',
  'maitrises.famille.objectifs': 'Ses objectifs',
  'maitrises.famille.paliers': 'Ses paliers',
  'maitrises.points': 'Paliers\u00a0: {liste}.',
  'maitrises.point.gagne': '{n} gagné',
  'maitrises.point.pas-encore': '{n} pas encore',
  'maitrises.point.vise': '{n} pas encore, demandé pour ta prochaine étape',
  'maitrises.palier.vise': 'Demandé pour ta prochaine étape.',
  'maitrises.legende.gagne': 'Palier gagné',
  'maitrises.legende.vise': 'Demandé pour ta prochaine étape',
  'maitrises.zone.dans': 'Dans la formation',
  'maitrises.points.apres': 'III à V après la formation',
  'maitrises.badge.pas-encore': 'Pas encore. {demande}',
  'maitrises.entree.niveau': 'Ton niveau\u00a0: {nom}',
  'maitrises.entree.lien': 'Voir tes maîtrises',
  'maitrises.gain.titre': 'Ce que tu viens de gagner',
  'maitrises.gain.palier': '{famille}\u00a0: palier {palier}',
  'maitrises.gain.niveau': 'Niveau {niveau}',
  'maitrises.gain.badge': 'Badge {badge}',
} as const satisfies Readonly<Record<string, string>>;
export type CleCopy = keyof typeof COPY;

/**
 * Written cuts: in a drawing, a word goes to the line only at a cut WRITTEN in it (U+00AD, by its escape,
 * as `schema.placement-ou-trading.algorithmes` above). A browser without a French hyphenation dictionary breaks a long
 * word anywhere with no hyphen (the test WebKit: « recommen / ce » on card 7), and Safari before iOS 17 ignores the
 * unprefixed `hyphens`. The whole word, then its form with the cut ; applied by the app at display time, on the visible
 * text only: the text of the course does not change, nor the name a screen reader reads.
 */
export const COUPURES_ECRITES: ReadonlyMap<string, string> = new Map([
  ['recommence', 'recom\u00admence'],
]);

/** The text with each WHOLE word of the table cut where it is written ; a text with none comes back as it is. */
export function avecCoupuresEcrites(texte: string): string {
  return texte.replace(/[\p{L}\p{M}\p{N}]+/gu, (mot) => COUPURES_ECRITES.get(mot) ?? mot);
}

const INSECABLE = String.fromCharCode(0xa0);
const INSECABLE_FINE = String.fromCharCode(0x202f);

/**
 * French spacing of a visible text: a sign, a closing « », a « % » never starts a
 * line, and « 3 à 5 » never parts. A no-break space before « : » (also at the end of a text) and « » », after « « »,
 * between a number and « % », around the « à » between two numbers ; a narrow one before « ; ? ! ». Its words unchanged,
 * pure and idempotent (a space it set is no longer a space it matches). Applied by the app at display time, on the
 * visible text only (the card text in `Enligne`, a drawing's lines, the corrections), never to a kept value.
 */
export function typographier(texte: string): string {
  return texte
    .replace(/ ([;!?])/g, `${INSECABLE_FINE}$1`)
    .replace(/ :(?=\s|$)/g, `${INSECABLE}:`)
    .replace(/« /g, `«${INSECABLE}`)
    .replace(/ »/g, `${INSECABLE}»`)
    .replace(/(\d) %/g, `$1${INSECABLE}%`)
    .replace(/(\d) à (?=\d)/g, `$1${INSECABLE}à${INSECABLE}`);
}
