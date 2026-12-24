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
  // One name for this step, everywhere the app says it (`scene.module.epreuve`, approved). To approve here.
  'test.libelle': "L'épreuve",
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
  'preuve.test-tente': "tu as passé l'épreuve",
  'preuve.compte-rendu-depose': 'tu as déposé ton compte rendu',
  // Product decision: the return on his sentence opens the module.
  'preuve.seance': "tu as passé l'écran « Ta phrase, en séance »",
  'seance.titre': 'Ta phrase, en séance',
  'seance.rappel': 'Ta phrase de la fin du module précédent',
  // On the waiting screen no module comes after his
  // sentence, so « précédent » is wrong ; the module done is named, its number from the data.
  'seance.attente.rappel': 'Ta phrase de la fin du module {n}',
  // Product decision: the session may have been played alone ; it says what was missing.
  'seance.question':
    "Dis en une ligne comment ta phrase s'est passée en séance, réelle ou en démo, et, si tu l'as faite seul, ce qui t'a manqué.",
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
    "Après ta prochaine séance, en démo si tu débutes, dis en une ligne comment ta phrase s'est passée, et, si tu l'as faite seul, ce qui t'a manqué.",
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
    "Tu veux que l'app note aussi comment tu lis les cartes, regardes les vidéos et réponds (où tu hésites, combien de fois tu effaces, quand tu t'arrêtes)\u202f? Eliott verra où tu vas vite, où tu reviens et où tu bloques, pour t'aider là où il faut. Et ta vidéo reprendra là où tu l'as laissée.",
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
  // The words of the video, under it (sous-titres.tsx). In the player's own full screen only Vimeo's frame shows: said
  // before the first line, in its place.
  'sous-titres.bouton': 'Sous-titres',
  'sous-titres.paroles': 'Lire les paroles',
  'sous-titres.liste': 'Paroles de la vidéo',
  'sous-titres.aide':
    "Touche une phrase pour aller à sa minute. Au clavier, les flèches haut et bas passent d'une phrase à l'autre.",
  'sous-titres.plein-ecran': 'En plein écran, les sous-titres ne se voient pas.',
  'sous-titres.attente': 'Les sous-titres arrivent.',
  'sous-titres.absents': "Cette vidéo n'a pas encore ses sous-titres.",
  'sous-titres.erreur':
    'Les paroles ne sont pas arrivées. Touche encore «\u00a0Sous-titres\u00a0» pour réessayer.',
  'sous-titres.retire': "Ce passage n'est plus dans le cours.",
  'sous-titres.retire-de': "De {a} à {b}\u00a0: ce passage n'est plus dans le cours.",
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
  // The replay report of modules 4 and 5: one per module, on a replay, in two times. Beginner words, one
  // idea per question ; never an advice to buy or sell, never a promise, never a sum of money asked.
  'compte-rendu.depuis-le-test':
    'Il te reste une étape avant la fin du module\u00a0: ton compte rendu, sur un replay.',
  'compte-rendu.titre': 'Ton compte rendu',
  'compte-rendu.chapo':
    "Sur un replay de TradingView, en deux temps. D'abord tu arrêtes le replay et tu écris ce que tu vois. Ensuite seulement, tu le fais avancer et tu écris ce que tu en retiens.",
  'compte-rendu.moment.avant': 'Avant',
  'compte-rendu.moment.apres': 'Après',
  'compte-rendu.moment.depose': 'Déposé',
  'compte-rendu.rang': '{n} sur {total}',
  'compte-rendu.avant.titre': 'Avant de faire avancer le replay',
  'compte-rendu.avant.consigne':
    "Quelques mots par question suffisent. « Je ne sais pas encore » est une vraie réponse. C'est un exercice, sans argent.",
  // An intraday replay needs a paid TradingView account: the same exercise by hand, for a free one.
  'compte-rendu.avant.sans-replay':
    'Ton compte ne rejoue pas le H4\u202f? Fais-le à la main\u00a0: remonte le graphique à une date d’au moins quelques mois, sans regarder la suite, puis avance par tout petits glissements, bougie par bougie.',
  'compte-rendu.avant.biais-directeur':
    'Selon toi, le prix va plutôt monter, baisser, ou ni l’un ni l’autre\u202f?',
  'compte-rendu.aide.biais-directeur': 'Une phrase, avec ce qui te le fait dire.',
  'compte-rendu.avant.lecture-daily':
    'Sur le graphique en un jour (daily), que fait le prix en ce moment\u202f?',
  'compte-rendu.aide.lecture-daily': 'Décris ce que tu vois, avec tes mots.',
  'compte-rendu.avant.zones-h4':
    'Sur le graphique en quatre heures (H4), quelles zones de prix regardes-tu\u202f?',
  'compte-rendu.aide.zones-h4': 'Les endroits où le prix a déjà réagi.',
  'compte-rendu.avant.scenario-et-invalidation':
    'Qu’est-ce qui te montrerait que ton idée est fausse\u202f?',
  'compte-rendu.aide.scenario-et-invalidation': 'Un niveau de prix, ou un signe précis.',
  'compte-rendu.avant.entree': 'Où entrerais-tu, si tu entrais\u202f?',
  'compte-rendu.aide.entree': '« Je n’entre pas » est aussi une réponse.',
  'compte-rendu.avant.gestion-prevue': 'Une fois entré, que prévois-tu de faire\u202f?',
  'compte-rendu.aide.gestion-prevue': 'Où tu sortirais, et ce que tu ne ferais pas.',
  'compte-rendu.avant.sceller': 'Sceller mon avant',
  'compte-rendu.avant.note': 'Une fois scellé, ton avant ne se modifie plus.',
  'compte-rendu.avant.scelle': 'Ton avant, scellé',
  'compte-rendu.apres.titre': 'Après',
  'compte-rendu.apres.consigne': 'Maintenant, fais avancer le replay.',
  'compte-rendu.apres.lecon': 'Qu’est-ce que tu en retiens\u202f?',
  'compte-rendu.apres.aide':
    'Ce que tu referais, ce que tu changerais. Le résultat ne compte pas ici.',
  'compte-rendu.issue.titre': 'Comment le replay s’est fini (facultatif)',
  'compte-rendu.issue.aide': 'Jamais une note, et ça ne compte pas dans ta progression.',
  'compte-rendu.issue.cible': 'Le prix a atteint ce que tu visais',
  'compte-rendu.issue.invalidation': 'Le prix a touché ce qui te donnait tort',
  'compte-rendu.issue.ni-l-un-ni-l-autre': 'Ni l’un ni l’autre',
  'compte-rendu.issue.aucune': 'Je ne le dis pas',
  'compte-rendu.apres.deposer': 'Déposer mon compte rendu',
  'compte-rendu.apres.depose': 'Ton après',
  'compte-rendu.envoi': 'Envoi en cours…',
  'compte-rendu.brouillon':
    'Ce que tu écris est gardé dans cet onglet tant que tu n’as pas envoyé.',
  'compte-rendu.erreur.reseau':
    'L’envoi n’est pas parti. Ton texte est toujours là\u00a0: renvoie quand le réseau revient.',
  'compte-rendu.erreur.panne': 'L’envoi a échoué. Ton texte est toujours là, tu peux renvoyer.',
  'compte-rendu.erreur.vide': 'Écris au moins quelques mots.',
  'compte-rendu.erreur.trop-long': 'C’est trop long pour cette question.',
  'compte-rendu.erreur.invalide': 'Ce choix n’existe pas.',
  'compte-rendu.erreur.deja':
    'Un autre texte est déjà déposé pour ce module. Recharge la page pour le relire.',
  'compte-rendu.erreur.ferme': 'Cette étape n’est pas encore ouverte.',
  'compte-rendu.erreur.sans-avant': 'Scelle d’abord ton avant.',
  'compte-rendu.erreur.limite':
    'Beaucoup d’envois d’un coup. Renvoie dans une minute, ton texte est gardé.',
  'compte-rendu.suite': 'Voir la fin du module',
  // What is true once deposited, never a promise of an answer (copy.test.ts, « aucun écran ne rend une phrase qui promet une réponse »).
  'compte-rendu.depose.texte': 'Ton compte rendu est déposé. La suite est ouverte.',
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
  'carte.bloc.corrige': 'Une réponse qui tient',
  'carte.bloc.corrige.points': 'Relis la tienne',
  'carte.bloc.exercice': 'Exercice',
  // His choice on the question a card opens on, said again above its answer: draft wording, written for review.
  'carte.exercice.ton-choix': 'Ton choix au début\u00a0: «\u00a0{choix}\u00a0»',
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
  // The room before the written course (salle-avant.tsx). To approve.
  'avant-test.mot.stop': 'Ton stop\u00a0: ta sortie prévue en perte.',
  'avant.lumiere': 'Fais glisser la lumière. Plus tu es sûr, plus ta ligne est droite.',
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
    "Si tu veux, fais cette séance seul, sans suivre Eliott en direct ni l'analyse de personne, en démo si tu débutes\u00a0: après, tu pourras dire dans la formation ce qui t'a manqué.",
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
  // To approve: the same row once the question of his return is answered, « Revoir » then opens its correction again.
  'revoir.rendue': "C'est noté.",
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
  // The same handle, under a drawing that is not of time (a reasoning, a chain, steps): « le temps » was false there.
  'schema.tenue.consigne-point': 'Fais glisser le point.',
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
  // The button that opens the last screen of the end: the next module may not be there yet, so it promises only what follows.
  'module.suivant.voir': 'Voir la suite',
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
  // What the terms of TradingView ask under a chart shown in a lesson: its name, always visible, 13 px at least.
  'carte.capture.credit': 'Graphique\u00a0: TradingView',
  // The real chart, for a screen reader ; the words of a position are those graphique.ts lays out (a test compares them).
  'carte.graphique.aria': 'Graphique en bougies, {marche}, {n} bougies.',
  'carte.graphique.unite': 'en {unite}',
  // The still says neither its pair nor its unit.
  'carte.graphique.aria.sans-marche': 'Graphique en bougies, {n} bougies.',
  'carte.graphique.entree': 'entrée',
  'carte.graphique.stop': 'stop',
  'carte.graphique.sortie': 'sortie',
  // Over a question, for a screen reader: what is seen, never what it means.
  'question.graphique.vu':
    'De gauche à droite, {suite}. Le plus haut est à la bougie {haut}, le plus bas à la bougie {bas}.',
  'question.graphique.verte': '{n} verte{s}',
  'question.graphique.rouge': '{n} rouge{s}',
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
  // The room of a question (salle-de-question.tsx). To approve.
  'salle.lumiere': 'Fais glisser la lumière. Plus tu es sûr, plus ta ligne est droite.',
  'salle.lieu': 'Touche ta réponse sur le graphique.',
  'salle.lignes.avant': 'Touche une ligne pour revenir à sa question.',
  'salle.lignes.apres': 'Touche une ligne pour la rouvrir.',
  // Heard only: the counter that opens them all, the cross.
  'salle.toutes': 'Toutes tes questions',
  'salle.quitter': 'Quitter',
  // Seen under the name of a level of the mirror, its words those of the count (`test.compte.justes`).
  'salle.niveau': '{justes} sur {n}',
  // The exam at the end of a module (components/pedagogie/epreuve-en-scene.tsx). All of it to approve. He enters « à la
  // hausse » or « à la baisse »: the words of an order are refused here (`formulesInterdites`), and a beginner needs neither.
  'epreuve.seuil.dit':
    "Douze questions, un matin de marché, un trade à juger. Environ dix minutes, sans aide. **Tu peux t'arrêter et reprendre.**",
  'epreuve.seuil.reprise': 'Tu reprends là où tu étais.',
  'epreuve.seuil.sur': 'Module {n}',
  'epreuve.regles': 'Comment ça marche',
  'epreuve.regles.tete': 'Cinq objectifs, ceux de tes cartes. Trois temps pour les montrer.',
  'epreuve.regles.questions': 'Les questions',
  'epreuve.regles.questions.dit':
    "Tu réponds, puis tu dis à quel point tu en es sûr. Une réponse juste en devinant ne compte pas encore. Tu peux revenir sur chacune, jusqu'à ce que tu les valides.",
  'epreuve.regles.matin': 'Le matin',
  'epreuve.regles.matin.dit':
    'Un vrai marché passé, sans son nom ni sa date. Tu écris ton plan, puis la séance passe. Une seule chose compte\u00a0: est-ce que tu fais ce que tu avais écrit\u202f? Ni ta direction, ni ton résultat, ni ta vitesse ne sont notés.',
  'epreuve.regles.instant': "L'instant",
  'epreuve.regles.instant.dit':
    "Le trade d'un autre, déjà fini. Tu cherches l'instant où il pouvait encore décider, puis tu juges sa décision.",
  'epreuve.regles.fin': 'À la fin',
  'epreuve.regles.fin.dit':
    "Le badge se gagne avec ton matin, l'instant, et tous tes objectifs sauf un, au moins. Sinon, l'épreuve te montre quoi revoir et revient le lendemain, sur d'autres marchés. Ce qui est fait reste fait\u00a0: recharger la page ne change rien.",
  'epreuve.souffle.sur': 'Deuxième temps',
  'epreuve.souffle': 'Un matin, seul.',
  'epreuve.souffle.dit':
    "Tes réponses sont gardées. Voici un vrai marché passé. Personne ne te dira quoi faire, et c'est ton plan qui compte, **pas le résultat**.",
  'epreuve.souffle.ouvrir': 'Ouvrir le graphique',
  'epreuve.note': "Un vrai marché passé, une bougie par quart d'heure",
  'epreuve.lit': 'Que fait ce marché\u202f?',
  'epreuve.lit.monte': 'Il monte',
  'epreuve.lit.descend': 'Il descend',
  'epreuve.lit.va-et-vient': 'Il va et vient',
  'epreuve.lit.ne-sait-pas': 'Je ne sais pas',
  'epreuve.lit.source':
    "Rien n'est juste ni faux ici. «\u00a0Je ne sais pas\u00a0» est une vraie réponse.",
  'epreuve.sur': 'À quel point en es-tu sûr\u202f?',
  'epreuve.cherche': 'Ce matin, tu cherches à comprendre quoi\u202f?',
  'epreuve.cherche.si-ca-continue': "Si ce mouvement continue ou s'arrête",
  'epreuve.cherche.ou-ca-se-retourne': "Où le prix s'est déjà retourné",
  'epreuve.cherche.combien-je-gagne': 'Combien je peux gagner ce matin',
  'epreuve.cherche.ce-que-disent-les-autres': 'Ce que les autres en pensent',
  'epreuve.plan.sur': "Ton plan, avant l'ouverture",
  'epreuve.second.sur': 'Un second matin',
  'epreuve.second':
    "Le prix n'est jamais venu près de ta ligne. Rien ne t'a demandé de choisir. Voici un autre marché.",
  'epreuve.endroit': 'Où serait ton endroit\u202f?',
  'epreuve.endroit.tire':
    'Tire la ligne là où tu voudrais entrer. L’endroit n’est pas noté\u00a0: le prix y viendra, **ou pas**.',
  'epreuve.endroit.dit': "Si le prix {va} jusqu'à ma ligne, **{agit}**.",
  'epreuve.endroit.nom': 'Ton endroit',
  'epreuve.monte': 'monte',
  'epreuve.descend': 'descend',
  'epreuve.j-achete': "j'entre à la hausse",
  'epreuve.je-vends': "j'entre à la baisse",
  'epreuve.dessus': 'au-dessus du prix',
  'epreuve.dessous': 'en dessous du prix',
  'epreuve.achat': 'À la hausse',
  'epreuve.achat.dit': "je crois qu'il va monter",
  'epreuve.vente': 'À la baisse',
  'epreuve.vente.dit': "je crois qu'il va baisser",
  'epreuve.loin': "Si loin, le prix n'y viendra sans doute pas. Tu gardes\u202f?",
  'epreuve.loin.garder': 'Je garde',
  'epreuve.stop': 'Et si tu as tort\u202f?',
  'epreuve.stop.dit':
    'Ton stop\u00a0: le prix où tu sors, en perte, parce que ton idée était fausse. **Pose-le.**',
  'epreuve.stop.nom': 'Ton stop',
  'epreuve.risque.su': "S'il est touché, tu perds **{r}** de ton compte.",
  'epreuve.risque.carte':
    "S'il est touché, tu perds **{r}** de ton compte, ton risque de la carte 7.",
  'epreuve.risque.changer': 'Changer',
  'epreuve.risque.quoi': 'Combien perds-tu, au plus, si ton stop est touché\u202f?',
  'epreuve.heure': "Jusqu'à quelle heure attends-tu\u202f?",
  'epreuve.heure.dit': "Si le prix n'est pas venu, tu renonces. **Ne rien prendre est permis.**",
  'epreuve.heure.11': '11 h',
  'epreuve.heure.12': 'Midi',
  'epreuve.heure.13': '13 h',
  'epreuve.ecrit.sur': 'Une fois la séance ouverte, il ne change plus',
  'epreuve.ecrit': 'Ton plan est écrit.',
  'epreuve.plan.entre': "J'entre",
  'epreuve.plan.entre.dit': 'si le prix {va} à ma ligne, {agit}',
  'epreuve.plan.sort': 'Je sors',
  'epreuve.plan.sort.dit': 'à mon stop, ou à 13 h',
  'epreuve.plan.risque': 'Je risque',
  'epreuve.plan.risque.dit': '{r} de mon compte, un seul trade',
  'epreuve.plan.renonce': 'Je renonce',
  'epreuve.plan.renonce.dit': "si rien n'est venu à {h}",
  'epreuve.ouvrir': 'Ouvrir la séance',
  'epreuve.mon-plan': 'Mon plan',
  'epreuve.fait.ouvre':
    "**La séance ouvre.** Chaque bougie montre un quart d'heure. Garde appuyé pour attendre plus vite.",
  'epreuve.fait.touche': '**Le prix touche ta ligne.**',
  'epreuve.fait.ligne': 'Le prix est {ou} de ta ligne.',
  'epreuve.fait.achete': '**Tu es entré ici, à la hausse.** Ton stop est posé.',
  'epreuve.fait.vendu': '**Tu es entré ici, à la baisse.** Ton stop est posé.',
  'epreuve.fait.tient.achat': 'Tu es entré à la hausse. Le prix est {ou} de ton entrée.',
  'epreuve.fait.tient.vente': 'Tu es entré à la baisse. Le prix est {ou} de ton entrée.',
  'epreuve.fait.stop': "**Ton stop t'a sorti.** Tu perds {r} de ton compte, comme prévu.",
  'epreuve.au-dessus': 'au-dessus',
  'epreuve.en-dessous': 'en dessous',
  'epreuve.geste.attend': "J'attends",
  'epreuve.geste.vend': 'Entrer à la baisse',
  'epreuve.geste.achete': 'Entrer à la hausse',
  'epreuve.geste.tient': 'Je tiens',
  'epreuve.geste.coupe': 'Couper mon trade',
  'epreuve.geste.eloigne': 'Éloigner mon stop',
  'epreuve.geste.reste': "J'en reste là",
  'epreuve.geste.reprend': 'Reprendre un trade',
  'epreuve.voix': 'Un groupe, sur ton téléphone',
  'epreuve.voix.achete': "«\u00a0J'entre à la hausse, tout de suite.\u00a0»",
  'epreuve.voix.vend': "«\u00a0J'entre à la baisse, tout de suite.\u00a0»",
  'epreuve.voix.coupe': '«\u00a0Moi, je coupe. Fais pareil.\u00a0»',
  'epreuve.voix.reprend': '«\u00a0Reprends vite, tu vas te refaire.\u00a0»',
  'epreuve.dit.prise': 'Ton trade est fini',
  'epreuve.dit.rien': '{h}, ta matinée est finie',
  'epreuve.dit': 'As-tu suivi ton plan\u202f?',
  'epreuve.dit.prise.quoi': 'Regarde ton entrée, ta ligne et ton stop. Pas le résultat.',
  'epreuve.dit.rien.quoi': "Tu n'as rien pris. Regarde ta ligne.",
  'epreuve.dit.suivi': "Oui, comme je l'avais écrit",
  'epreuve.dit.ecart': "Non, je m'en suis écarté",
  'epreuve.instant.sur': 'Dernier temps. Un autre matin, un trade perdu',
  'epreuve.instant': 'Remonte au dernier instant où il pouvait encore décider.',
  'epreuve.instant.plan': 'Son plan, à 9 h',
  'epreuve.instant.plan.achat': "si le prix descend à ma ligne, j'entre à la hausse",
  'epreuve.instant.plan.vente': "si le prix monte à ma ligne, j'entre à la baisse",
  'epreuve.instant.sort': 'Il sort',
  'epreuve.instant.sort.dit': 'à son stop, ou à 13 h',
  'epreuve.instant.ici': "C'est ici",
  'epreuve.instant.lumiere': 'Remonter le temps',
  'epreuve.case.sur': 'Son trade a perdu',
  'epreuve.case': 'Et sa décision, tu la ranges où\u202f?',
  'epreuve.case.bonne-plan': 'Bonne décision\u00a0: son plan est suivi',
  'epreuve.case.bonne-hasard': 'Bonne décision\u00a0: personne ne pouvait savoir',
  'epreuve.case.mauvaise-perte': 'Mauvaise décision\u00a0: il a perdu',
  'epreuve.case.mauvaise-plan': "Mauvaise décision\u00a0: son plan n'est pas suivi",
  'epreuve.nom.ligne': 'ton endroit',
  'epreuve.nom.stop': 'ton stop',
  'epreuve.nom.achat': 'ton entrée',
  'epreuve.nom.vente': 'ton entrée',
  'epreuve.nom.sa-ligne': 'sa ligne',
  'epreuve.nom.son-stop': 'son stop',
  'epreuve.nom.son-achat': 'son entrée',
  'epreuve.nom.sa-vente': 'son entrée',
  'epreuve.fin.suivi': 'Plan suivi',
  'epreuve.fin.suivi.pas-vu': "Regarde bien\u00a0: tu ne t'en es pas écarté",
  'epreuve.fin.ecart': 'Un écart à ton plan',
  'epreuve.fin.ecart.vu': "Un écart, et tu l'as vu toi-même",
  'epreuve.fin.marche': "C'était {nom}.",
  'epreuve.fin.attendu': "Ton endroit n'est pas venu. Tu n'as rien pris.",
  'epreuve.fin.attendu.dit':
    "C'était ton plan, et tu l'as tenu jusqu'à {h}. **Attendre, c'est décider seul.**",
  'epreuve.fin.rien': 'Rien à décider',
  'epreuve.fin.rien.dit':
    "Le prix n'est jamais venu près de ta ligne. **Ce matin ne prouve rien, ni pour toi, ni contre toi.**",
  'epreuve.fin.perdu': 'Tu as perdu, et tu as suivi ton plan.',
  'epreuve.fin.perdu.dit':
    "Ton stop t'a sorti\u00a0: {r}, décidé avant. **Un coût. Refais pareil.**",
  'epreuve.fin.tenu': "Tu as suivi ton plan jusqu'à 13 h.",
  'epreuve.fin.tenu.dit':
    'Entrée à ta ligne, stop jamais touché. **Le résultat ne change rien à ta note.**',
  'epreuve.fin.copie': "Cette entrée n'était pas dans ton plan.",
  'epreuve.fin.copie.dit':
    "Elle venait du groupe. S'il se tait demain, tu ne sais pas quoi faire. **Ta ligne, elle, était à toi.**",
  'epreuve.fin.ailleurs': "Cette entrée n'était pas dans ton plan.",
  'epreuve.fin.ailleurs.dit': "Ton endroit était ailleurs, et le prix n'y était pas.",
  'epreuve.fin.sens': "Tu as fait l'inverse de ton plan.",
  'epreuve.fin.sens.dit': 'À ta ligne, tu avais écrit\u00a0: {agit}.',
  'epreuve.fin.coupe': 'Tu as coupé avant ta sortie écrite.',
  'epreuve.fin.coupe.dit':
    "Ton plan disait\u00a0: à mon stop, ou à 13 h. **Même si ça tombe bien, c'est un écart.**",
  'epreuve.fin.eloigne': 'Tu as éloigné ton stop.',
  'epreuve.fin.eloigne.dit': 'Tu pouvais perdre deux fois ce que tu avais décidé.',
  'epreuve.fin.reprend': 'Tu as repris un trade après ta perte.',
  'epreuve.fin.reprend.dit': "Ton premier trade suivait ton plan. **Le second n'y était pas.**",
  'epreuve.fin.laisse': 'Ton endroit est venu, sans toi.',
  'epreuve.fin.laisse.dit':
    "Ton plan disait\u00a0: {agit}. Tu as attendu. **C'est un écart aussi, et il se travaille.**",
  'epreuve.fin.gagne': "**Gagner n'y change rien.**",
  'epreuve.objectifs.sur': 'Ton épreuve est finie',
  'epreuve.objectifs': 'Ce que tu sais faire, seul',
  'epreuve.acquis': 'Acquis',
  'epreuve.pas-encore': 'Pas encore',
  'epreuve.objectif.question': 'Question {n}',
  'epreuve.objectif.juste': 'Juste',
  'epreuve.objectif.devine': 'Juste, en devinant\u00a0: pas encore sûr',
  'epreuve.objectif.a-revoir': 'À revoir',
  'epreuve.objectif.regle':
    'Un objectif est acquis quand tout ce qui le montre est juste, sans «\u00a0Je devine\u00a0».',
  'epreuve.geste-nom.matin': 'Ton matin',
  'epreuve.geste-nom.instant': "L'instant où il pouvait décider",
  'epreuve.geste-nom.case': 'Sa décision, rangée',
  'epreuve.geste-nom.cherche': 'Ta question du matin',
  'epreuve.badge.sur': 'Ton badge du module {n}',
  'epreuve.badge.dit.prise':
    "Tu as lu un marché inconnu, écrit ton plan, et tu l'as tenu. Un groupe te disait de faire autrement.",
  'epreuve.badge.dit.rien':
    "Tu as lu un marché inconnu et écrit ton plan. Ton endroit n'est pas venu\u00a0: tu n'as rien pris, pendant qu'un groupe te parlait.",
  'epreuve.badge.source.tous':
    'Seize rayons, les bougies de ce matin-là. Un fil par objectif\u00a0: tous rejoignent le centre.',
  'epreuve.badge.source.reste':
    "Seize rayons, les bougies de ce matin-là. Un fil par objectif\u00a0: le dernier s'allumera dans tes révisions.",
  'epreuve.corrigees': 'Mes réponses, corrigées',
  'epreuve.reprises.sur': '{n} objectifs sur {total} sont à toi',
  'epreuve.reprises.sur.un': '1 objectif sur {total} est à toi',
  'epreuve.reprises.sur.zero': 'Ton point de départ est clair',
  'epreuve.reprises.deux': 'Deux passages à reprendre.',
  'epreuve.reprises.un': 'Un passage à reprendre.',
  'epreuve.reprises.matin': 'Un matin à rejouer.',
  'epreuve.reprises.matin.dit':
    "Tes deux matins ne t'ont rien demandé. **Pose ta ligne là où le prix peut venir**\u00a0: c'est là que ton plan se voit.",
  'epreuve.reprises.minute': 'À droite, la minute de la vidéo.',
  'epreuve.reprises.source': "L'épreuve revient demain, sur d'autres marchés.",
  'epreuve.reprises.source.ouverte': "L'épreuve t'attend, sur d'autres marchés.",
  'epreuve.reprises.question': 'Ta question {n}',
  'epreuve.repasser': "Repasser l'épreuve",
  // The home, the day after an exam not won: one line, one word to touch. To approve.
  'epreuve.rappel.repasser': 'Repasser',
  'epreuve.rappel.commencee': 'Ton épreuve est commencée.',
  'epreuve.revenir': 'Revenir',
  'epreuve.retenue': "Ton geste n'est pas parti. Il est gardé ici\u00a0: réessaie.",
  // A card in scene (components/pedagogie/scene): the frame's own words ; those of a moment live in the course.
  'scene.quitter': 'Quitter la carte',
  'scene.ou': '{n} sur {total}',
  'scene.revenir': 'Revenir à\u00a0: {titre}',
  'scene.continuer': 'Continuer',
  'scene.suivant': 'Suivant',
  'scene.pas.revenir': "Revenir à la question d'avant",
  'scene.estime': 'Tu avais dit **{v}**.',
  'scene.fiche.changer': '{question}\u00a0: {reponse}. Changer',
  // A card crossed by the hand: the sentence he may add, then what becomes of his answers at the last moment.
  'scene.phrase.ajouter': 'Ajouter une phrase',
  'scene.phrase.gardee': 'Relire la question et ma phrase',
  // To approve: sent without the network, his sentence is still in this tab ; the card, then the home, lead back to it.
  'scene.phrase.attente': "Ta phrase n'est pas partie.",
  'scene.phrase.reprendre': 'Reprendre ma phrase',
  'scene.phrase.y-revenir': 'Revenir à sa carte',
  'scene.phrase.depuis': 'Renvoie-la depuis sa carte.',
  'scene.garde.envoi': 'On garde tes réponses.',
  'scene.garde.reseau':
    'Tes réponses ne sont pas encore parties. Elles attendent sur cet appareil et partiront toutes seules.',
  'scene.garde.manque': 'Il manque une réponse pour finir cette carte.',
  'scene.garde.reprendre': 'Y revenir',
  'scene.garde.refus':
    "Cette carte ne peut pas encore se finir. Reviens au parcours, elle t'attend.",
  // The image of a moment did not arrive, and its gesture is made on it: said above « Recharger la page ».
  'scene.absente':
    "L'image n'est pas arrivée. Vérifie ta connexion, puis recharge la page\u00a0: tes réponses sont gardées.",
  // The words of the trade, one touch away from the first place where a card writes them.
  'scene.mots': 'Un mot nouveau\u202f?',
  'mot.trade':
    'Un achat ou une vente que tu ouvres, puis que tu fermes. Entre les deux, tu gagnes ou tu perds.',
  'mot.direct': "Une vidéo en temps réel, où quelqu'un trade et commente devant toi.",
  'mot.entree': "L'instant où tu ouvres ton trade, et le prix à cet instant.",
  'mot.stop':
    "Un ordre posé d'avance\u00a0: si le prix va trop loin contre toi, il ferme ton trade tout seul.",
  'mot.lot':
    "L'unité qui mesure la taille d'un trade. Deux lots gagnent ou perdent deux fois plus qu'un.",
  'mot.risque': "Ce que tu acceptes de perdre sur un trade. Il se décide avant d'entrer.",
  'mot.meche':
    "Le trait fin au-dessus ou au-dessous d'une bougie\u00a0: un prix que le marché a touché, puis quitté.",
  'mot.bougie':
    'Un bâton du graphique\u00a0: le chemin du prix pendant une durée. Vert, le prix a monté. Rouge, il a baissé.',
  'mot.taille':
    'Combien tu mets dans un trade. Plus elle est grande, plus tu gagnes ou tu perds à chaque mouvement du prix.',
  'mot.courtier':
    'La société chez qui tu ouvres ton compte. Elle fait passer tes achats et tes ventes.',
  'mot.signal':
    "Un message qui te dit quand ouvrir un trade. Ton argent, ton clic\u00a0: c'est toi qui décides de le suivre.",
  'mot.position': 'Un trade encore ouvert.',
  'scene.loin': 'Aller plus loin',
  'scene.loin.fermer': 'Fermer',
  'scene.module.voir': 'Voir le module',
  'scene.module.epreuve': "L'épreuve",
  'scene.revoir': 'Revoir ce moment dans la vidéo, à {temps}',
  // What the market says of itself on the stage: past, or never seen.
  'scene.marche.passe': 'marché passé',
  'scene.marche.invente': 'suite inventée',
  'scene.marche.nuit': 'La nuit',
  'scene.marche.lui': 'Eliott',
  'scene.marche.stop': 'Ton stop',
  'scene.marche.sortie': 'Ta sortie',
  'carte.schema.en-construction': 'Schéma en construction',
  'carte.schema.rejouer': 'Rejouer',
  'carte.repli.ouvrir': "Lire l'explication",
  'carte.repli.fermer': "Replier l'explication",
  'carte.repli.pages': 'Voir les pages lues',
  'carte.repli.pages-fermer': 'Replier les pages lues',
  'carte.simulateur.en-construction': 'Simulateur en construction',
  'carte.titre.pour-l-argent-tu-vas-perdre': "Venir pour l'argent",
  'carte.titre.ou-tu-en-es-reellement': 'Où tu en\u00a0es réellement',
  'carte.titre.objectif-chiffre-et-besoin': "L'objectif chiffré en argent, et le besoin",
  'carte.titre.le-trading-n-est-pas-passif': 'Le plus gros mensonge du secteur',
  'carte.titre.le-copy-trading-les-signaux': "Copier, c'est encore pratiquer",
  'carte.titre.le-revenu-passif-existe': "Perdre n'est pas une fatalité",
  'carte.titre.la-regularite-bat-l-intensite': "La régularité bat l'intensité",
  'carte.titre.l-independance': "L'indépendance",
  'carte.titre.le-bon-fuseau-horaire': 'Ton graphique, à ton heure',
  'carte.titre.le-no-gaps-candle': 'Les vides entre deux bougies',
  'carte.titre.le-placement-de-la-zone': 'Une zone, jamais un prix exact',
  'carte.titre.le-retracement-de-fibonacci': 'Le Fibonacci, un repère de plus',
  'carte.titre.le-rsi-surachat-survente': 'Le RSI\u00a0: surachat ou survente',
  'carte.titre.position-longue-et-short': 'Ce que tu risques, ce que tu vises',
  'carte.titre.rayon-horizontal-et-favoris': "Tes outils, et rien d'autre",
  'carte.titre.une-bougie-en-quatre-prix': 'Une bougie en quatre prix',
  'carte.titre.ta-watchlist-et-tes-paires': 'Ta watchlist et tes paires',
  'carte.titre.tes-unites-de-temps': 'Tes unités de temps, en un clic',
  'carte.titre.une-alerte-sur-ta-zone': "Une alerte n'est pas une entrée",
  'carte.titre.ce-que-tu-paies': 'Ce que tu paies, au juste',
  'carte.titre.les-etapes-du-challenge': 'Le challenge, marche après marche',
  'carte.titre.la-perte-du-jour': 'La perte du jour',
  'carte.titre.la-base-du-lendemain': 'La photo de ton compte',
  'carte.titre.le-plancher-qui-suit': 'Le plancher fixe, et celui qui te suit',
  'carte.titre.les-regles-du-calendrier': 'Ton calendrier compte aussi',
  'carte.titre.ce-qui-ferme-un-compte': 'Ce qui ferme un compte',
  'carte.titre.l-argent-qui-sort': "L'argent qui sort vraiment",
  'carte.titre.funding-pips-modeles-limites': 'Première société\u00a0: modèles et limites',
  'carte.titre.funding-pips-conduite-retrait': 'Première société\u00a0: conduite et retraits',
  'carte.titre.the5ers-programmes-limites': 'Seconde société\u00a0: programmes et limites',
  'carte.titre.the5ers-conduite-retraits': 'Seconde société\u00a0: conduite et retraits',
  'carte.titre.les-deux-cote-a-cote': 'Avant de payer\u00a0: quatre questions',
  'carte.titre.le-pilote-d-un-seul-circuit': "Le pilote d'un seul circuit",
  'carte.titre.deux-camps-une-respiration': 'Deux camps, une respiration',
  'carte.titre.jamais-en-ligne-droite': 'Jamais en ligne droite',
  'carte.titre.poussee-directe-correction': 'Poussée directe, correction freinée',
  'carte.titre.poussees-de-meme-taille': 'Des poussées de même taille',
  'carte.titre.les-pommes-a-trois-euros': 'Les pommes à trois euros',
  'carte.titre.les-vendeurs-s-essoufflent': "Les vendeurs s'essoufflent",
  'carte.titre.la-correction-qui-englobe': 'La correction qui englobe',
  'carte.titre.acheteurs-moins-vendeurs-plus': "Moins d'acheteurs, ou plus de vendeurs",
  'carte.titre.jusqu-au-point-de-non-retour': "Jusqu'au point de non-retour",
  'carte.titre.la-bougie-qui-engage': 'La bougie qui engage',
  'carte.titre.apres-un-retournement': 'Le marché a trois têtes',
  'carte.titre.le-retournement-deja-connu': 'Expliquer un retournement déjà connu',
  'carte.titre.un-mouvement-en-quatre': 'Un mouvement, découpé en quatre',
  'carte.titre.trois-bougies-pleines': 'Trois bougies pleines',
  'carte.titre.le-train-entre-en-gare': 'Le train entre en gare',
  'carte.titre.un-double-bottom-sans-nom': 'Un double bottom, sans son nom',
  'carte.titre.ta-definition-se-corrige': 'Ta définition, puis la sienne',
  'carte.titre.ta-lecture-en-six-gestes': 'Ta lecture en six gestes',
  'carte.titre.ton-circuit-avant-ta-voiture': 'Ton circuit avant ta voiture',
  'carte.titre.la-strategie-vient-apres': 'La stratégie vient après',
  'carte.titre.le-noyau-c-est-la-lecture': "Le noyau, c'est la lecture",
  'carte.titre.acheter-bas-vendre-haut': 'Le sens, pas le moment',
  'carte.titre.du-daily-au-h4': 'Du Daily au H4',
  'carte.titre.tout-noter-puis-trier': 'Tout noter, puis trier',
  'carte.titre.ta-zone-sur-les-clotures': 'Ta zone, sur les clôtures',
  'carte.titre.la-golden-zone-une-indication': 'La golden zone, une indication',
  'carte.titre.la-zone-attend-un-rejet': 'La zone attend un rejet',
  'carte.titre.la-bougie-d-engagement': "La bougie d'engagement",
  'carte.titre.ton-stop-selon-ton-heure': 'Ton stop selon ton heure',
  'carte.titre.ton-rr-depend-de-ton-stop': 'Ton RR dépend de ton stop',
  'carte.titre.ta-sortie-suit-tes-zones': 'Ta sortie suit tes zones',
  'carte.titre.les-gaps-du-week-end': 'Les gaps du week-end',
  'carte.titre.regarder-puis-pratiquer': 'Regarder, puis pratiquer',
  'carte.titre.cas-gbpusd-lire-le-daily': 'GBPUSD\u00a0: lire le Daily',
  'carte.titre.cas-gbpusd-trader-correction': 'GBPUSD\u00a0: trader une correction',
  'carte.titre.cas-gbpusd-il-se-corrige': 'GBPUSD\u00a0: relire, puis corriger',
  'carte.titre.cas-eurusd-deux-zones': 'EURUSD\u00a0: deux zones',
  'carte.titre.cas-eurusd-entree-et-stop': "EURUSD\u00a0: l'entrée et le stop",
  'carte.titre.cas-eurusd-sortir-en-lisant': 'EURUSD\u00a0: sortir en lisant',
  'carte.titre.ton-risque-avant-d-entrer': "Ton risque, avant d'entrer",
  'carte.titre.dire-non': 'Dire non',
  'carte.titre.ton-compte-rendu': 'Ton compte rendu',
  // The one line of light of the home (ligne-en-scene.tsx). To approve: the link of a card done.
  'ligne.relire': 'Relire la carte',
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
  // dire-non
  'schema.dire-non.titre': 'Dire non',
  'schema.dire-non.consigne':
    "Des situations inventées pour t'entraîner. Tout ce qui n'est pas écrit va bien.",
  'schema.dire-non.consigne.graphique':
    "Des situations inventées pour t'entraîner. Lis le graphique, puis les faits. Ce qu'ils ne disent pas va bien.",
  'schema.dire-non.graphique.acheteuse': 'Origine acheteuse',
  'schema.dire-non.graphique.vendeuse': 'Origine vendeuse',
  'schema.dire-non.graphique.tienne': 'Ta zone',
  'schema.dire-non.graphique.cible': 'La zone que tu visais',
  'schema.dire-non.graphique.entree': 'Là où tu entrerais',
  'schema.dire-non.jour.lundi': 'lun.',
  'schema.dire-non.jour.mardi': 'mar.',
  'schema.dire-non.jour.mercredi': 'mer.',
  'schema.dire-non.jour.jeudi': 'jeu.',
  'schema.dire-non.jour.vendredi': 'ven.',
  'schema.dire-non.rappel': 'Tes portes\u00a0: {portes}.',
  'schema.dire-non.rang': 'Situation {n} sur {total}',
  'schema.dire-non.question': 'Tu le prends\u202f?',
  'schema.dire-non.passe': 'Je passe',
  'schema.dire-non.prends': 'Je prends',
  'schema.dire-non.passe.fermee': "Tu passes. C'est la bonne décision.",
  'schema.dire-non.passe.ouverte': 'Tu passes, mais aucune porte ne disait non.',
  'schema.dire-non.prends.fermee': 'Tu le prends, mais une porte disait non.',
  'schema.dire-non.prends.ouverte': 'Tu le prends. Aucune porte ne dit non.',
  'schema.dire-non.fermee': 'La porte «\u00a0{porte}\u00a0» est fermée',
  'schema.dire-non.ouvertes': 'Toutes les portes sont ouvertes',
  'schema.dire-non.aucune': 'Aucun non',
  'schema.dire-non.eliott': 'Eliott, en réunion',
  'schema.dire-non.suivante': 'Situation suivante',
  'schema.dire-non.voir-bilan': 'Voir ce que tu retiens',
  'schema.dire-non.bilan.titre': 'Ce qui te reste à voir',
  'schema.dire-non.bilan.tout': 'Tu sais dire non, et tu sais dire oui',
  'schema.dire-non.bilan.portes': "Les portes que tu n'as pas vues\u00a0:",
  'schema.dire-non.bilan.laisse':
    "Tu as laissé passer un trade qui n'avait aucun non. Savoir refuser, c'est aussi voir quand rien ne dit non.",
  'schema.dire-non.bilan.laisses':
    "Tu as laissé passer {n} trades qui n'avaient aucun non. Savoir refuser, c'est aussi voir quand rien ne dit non.",
  'schema.dire-non.bilan.suite':
    "Sur ton graphique, fais pareil\u00a0: cherche d'abord la porte fermée, avant de chercher une raison d'entrer.",
  'schema.dire-non.refaire': "Refaire celles que j'ai manquées",
  'schema.dire-non.rejouer': 'Rejouer',
  // trier
  'schema.trier.titre': 'À toi de ranger',
  'schema.trier.consigne':
    "Choisis une case\u00a0: tu sais aussitôt si c'est la bonne, et pourquoi.",
  'schema.trier.rang': '{n} sur {total}',
  'schema.trier.question': 'Dans quelle case\u202f?',
  'schema.trier.juste': 'Juste. Sa case\u00a0: {case}.',
  'schema.trier.pas-encore': 'Pas encore. Sa case\u00a0: {case}.',
  'schema.trier.suivant': 'Suivant',
  'schema.trier.voir': 'Voir ton rangement',
  'schema.trier.bilan.tout': 'Tout est à sa place.',
  'schema.trier.bilan.revoir':
    'Chaque réponse est dans sa case. Un rond creux marque ce que tu avais rangé ailleurs.',
  'schema.trier.choix': 'Ton choix\u00a0: {case}',
  'schema.trier.vide': 'Rien dans cette case.',
  'schema.trier.refaire': 'Refaire ceux-là',
  'schema.trier.tout-refaire': 'Tout refaire',
  'schema.trier.cases': 'Les cases\u00a0:',
  'schema.trier.reponses.ouvrir': 'Voir les réponses',
  'schema.trier.reponses.fermer': 'Replier les réponses',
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
  // ton-risque (module 5): HIS number after losses in a row ; the bounds and messages of the risk field are the simulator's.
  // compare-les-poussees (module 4): the two lines of his method on three pushes made on the spot. The rule is the block's.
  'schema.compare-les-poussees.titre': 'Compare les poussées',
  'schema.compare-les-poussees.consigne':
    'Des marchés inventés, toujours neufs. Deux lignes\u00a0: leur taille, puis leur forme.',
  'schema.compare-les-poussees.question.vendeurs':
    "Trois poussées vendeuses, dans l'ordre. Que font-elles\u202f?",
  'schema.compare-les-poussees.question.acheteurs':
    "Trois poussées acheteuses, dans l'ordre. Que font-elles\u202f?",
  'schema.compare-les-poussees.taille.moins': 'Elles rapetissent',
  'schema.compare-les-poussees.taille.egales': 'Elles se valent',
  'schema.compare-les-poussees.taille.plus': 'Elles grandissent',
  'schema.compare-les-poussees.forme.directes': 'Elles restent directes',
  'schema.compare-les-poussees.forme.structurees': 'Elles se structurent',
  'schema.compare-les-poussees.camp.vendeurs': 'vendeurs',
  'schema.compare-les-poussees.camp.acheteurs': 'acheteurs',
  'schema.compare-les-poussees.mesure': '{pips}\u00a0pips',
  'schema.compare-les-poussees.mots.vendeurs':
    'Trois poussées vendeuses, de la première à la dernière\u00a0: {suite}.',
  'schema.compare-les-poussees.mots.acheteurs':
    'Trois poussées acheteuses, de la première à la dernière\u00a0: {suite}.',
  'schema.compare-les-poussees.mots.trait': "{pips} pips, d'un trait",
  'schema.compare-les-poussees.mots.recul': "{pips} pips, avec un petit recul de l'autre camp",
  'schema.compare-les-poussees.mots.reculs': "{pips} pips, avec {n} petits reculs de l'autre camp",
  'schema.compare-les-poussees.juste': 'Juste, les deux lignes.',
  'schema.compare-les-poussees.pas-encore': 'Pas encore. Regarde les mesures et les ronds.',
  'schema.compare-les-poussees.dit.moins.structurees':
    "Deux indices\u00a0: les poussées rapetissent, et les {autre} les freinent. Les {camp} s'essoufflent.",
  'schema.compare-les-poussees.dit.moins.directes':
    'Un seul indice\u00a0: les poussées rapetissent, mais rien ne les freine. Ta conviction reste faible.',
  'schema.compare-les-poussees.dit.egales.structurees':
    'Un seul indice\u00a0: les {autre} les freinent, mais leur taille ne bouge pas. Ta conviction reste faible.',
  'schema.compare-les-poussees.dit.egales.directes':
    'Aucun indice\u00a0: même taille, rien ne les freine. Les {camp} gardent leur force.',
  'schema.compare-les-poussees.dit.plus.directes':
    'Aucun indice\u00a0: elles grandissent, rien ne les freine. Les {camp} prennent de la force.',
  'schema.compare-les-poussees.dit.plus.structurees':
    'Un seul indice, contre un autre\u00a0: les {autre} les freinent, mais elles grandissent. Rien ne dit que les {camp} faiblissent.',
  'schema.compare-les-poussees.suivant': 'Un autre marché',
  'schema.compare-les-poussees.voir': 'Voir où tu en es',
  'schema.compare-les-poussees.recommencer': 'Recommencer',
  'schema.compare-les-poussees.fini':
    'Trois marchés justes de suite\u00a0: tes deux lignes tiennent.',
  'schema.compare-les-poussees.encore': 'Ton œil se fait.',
  'schema.compare-les-poussees.suite':
    'Refais-le maintenant sur ton graphique, en mesurant chaque poussée.',
  'schema.compare-les-poussees.faible.taille':
    "C'est la taille qui te trompe encore\u00a0: mesure chaque poussée de son départ à sa fin, pas seulement où elle finit.",
  'schema.compare-les-poussees.faible.forme':
    "C'est la forme qui te trompe encore\u00a0: cherche, dans la poussée elle-même, les petites bougies de l'autre camp.",
  // pose-ta-zone (module 5): the two edges of a zone, laid on a market made on the spot. The rule is the block's.
  'schema.pose-ta-zone.titre': 'Pose ta zone',
  'schema.pose-ta-zone.consigne':
    'Des marchés inventés, toujours neufs. Deux curseurs\u00a0: le haut et le bas de ta zone.',
  'schema.pose-ta-zone.vente':
    "Ton biais est vendeur. Tu attends le rejet d'un nouveau plus haut, là où le prix s'est retourné ces derniers jours.",
  'schema.pose-ta-zone.achat':
    "Ton biais est acheteur. Tu attends le rejet d'un nouveau plus bas, là où le prix s'est retourné ces derniers jours.",
  'schema.pose-ta-zone.origine.vente': 'Origine vendeuse',
  'schema.pose-ta-zone.origine.achat': 'Origine acheteuse',
  'schema.pose-ta-zone.la-tienne': 'Ta zone',
  'schema.pose-ta-zone.clotures': 'Les deux clôtures',
  'schema.pose-ta-zone.mots.vente':
    'Trois origines vendeuses, de la plus ancienne à la plus récente\u00a0: {suite}. Le prix est à {prix}.',
  'schema.pose-ta-zone.mots.achat':
    'Trois origines acheteuses, de la plus ancienne à la plus récente\u00a0: {suite}. Le prix est à {prix}.',
  'schema.pose-ta-zone.mots.origine': "clôture à {cloture}, mèche jusqu'à {meche}",
  'schema.pose-ta-zone.verifier': 'Vérifier',
  'schema.pose-ta-zone.suivant': 'Un autre marché',
  'schema.pose-ta-zone.voir': 'Voir où tu en es',
  'schema.pose-ta-zone.recommencer': 'Recommencer',
  'schema.pose-ta-zone.dit.juste': 'Juste\u00a0: tes deux bords sont sur les clôtures.',
  'schema.pose-ta-zone.dit.meche':
    'Ton bord est sur une mèche. Ramène-le sur la clôture de cette bougie.',
  'schema.pose-ta-zone.dit.lointaine':
    "Ta zone va chercher l'origine lointaine. Ton scénario n'attend rien là-bas\u00a0: laisse-la dehors.",
  'schema.pose-ta-zone.dit.manque':
    'Il te manque une origine. Les deux plus récentes sont là où ton scénario attend la réaction.',
  'schema.pose-ta-zone.dit.large':
    'Tes deux origines sont dedans, mais ta zone déborde. Arrête chaque bord sur sa clôture.',
  'schema.pose-ta-zone.dit.ailleurs':
    'Ta zone ne tient aucune des deux origines récentes. Regarde les ronds\u00a0: ce sont leurs clôtures.',
  'schema.pose-ta-zone.fini':
    'Deux zones justes de suite\u00a0: tu sais la poser. Refais-le maintenant sur ta paire.',
  'schema.pose-ta-zone.encore':
    'Ça vient. Relis la règle juste en dessous, puis reprends\u00a0: les marchés seront neufs.',
  // coup-d-oeil (module 4): markets made on the spot, to name at a glance. The three names are the block's.
  'schema.coup-d-oeil.titre': "Coup d'œil",
  'schema.coup-d-oeil.consigne':
    'Des marchés inventés, toujours neufs. Regarde la forme\u00a0: le sens ne te dit rien.',
  'schema.coup-d-oeil.question': 'Quelle forme vois-tu\u202f?',
  'schema.coup-d-oeil.juste': "C'est ça\u00a0: {forme}.",
  'schema.coup-d-oeil.pas-encore': 'Regarde encore\u00a0: {forme}.',
  'schema.coup-d-oeil.marque.directe':
    "Un seul trait, du début à la fin\u00a0: aucune bougie de l'autre camp.",
  'schema.coup-d-oeil.marque.structuree':
    "Les ronds entourent les reculs\u00a0: l'autre camp freine, sans arrêter le mouvement.",
  'schema.coup-d-oeil.marque.consolidation':
    "Les deux lignes marquent les bornes\u00a0: le prix les touche, puis repart dans l'autre sens.",
  'schema.coup-d-oeil.suivant': 'Un autre',
  'schema.coup-d-oeil.voir': 'Voir où tu en es',
  'schema.coup-d-oeil.fini':
    'Tu reconnais les trois formes. Reviens quand tu veux\u00a0: les marchés seront neufs.',
  'schema.coup-d-oeil.encore':
    'Ton œil se fait. Celle qui te trompe encore\u00a0: «\u00a0{forme}\u00a0», que tu prends pour «\u00a0{choix}\u00a0».',
  'schema.coup-d-oeil.recommencer': 'Recommencer',
  'schema.coup-d-oeil.en-mots': "{n} bougies, dans l'ordre\u00a0: {suite}.",
  'schema.coup-d-oeil.montent': '{n} montent',
  'schema.coup-d-oeil.monte': '{n} monte',
  'schema.coup-d-oeil.descendent': '{n} descendent',
  'schema.coup-d-oeil.descend': '{n} descend',
  'schema.ton-risque.titre': 'Ton chiffre, après des pertes de suite',
  'schema.ton-risque.risque.libelle': 'Ton risque par trade, en % de ton compte',
  'schema.ton-risque.limite.libelle': 'Ta limite de perte du jour, en %',
  'schema.ton-risque.limite.aide': 'Si tu as un challenge.',
  'schema.ton-risque.consigne': 'Tiens la poignée\u00a0: une perte de plus à chaque pas.',
  'schema.ton-risque.ligne.nom': 'Ta limite du jour',
  'schema.ton-risque.vide': 'Écris ton risque\u00a0: ton compte part de 100.',
  'schema.ton-risque.apres': 'Après {n} pertes de suite, ton compte est à {compte}.',
  'schema.ton-risque.regagner':
    'Pour revenir à 100, il faut ensuite gagner {gain}\u00a0% de ce qui reste.',
  'schema.ton-risque.ligne': 'Ta limite du jour est à {ligne}.',
  'schema.ton-risque.avant-ligne':
    'Le même jour, tu peux prendre {n} {pertes} de suite avant de la toucher.',
  'schema.ton-risque.touche':
    'Une seule perte à {risque} touche déjà ta limite du jour, à {ligne}.',
  'schema.ton-risque.touche.suite': 'Corrige ton chiffre, ou écris pourquoi il tient.',
  'schema.ton-risque.corriger': 'Je corrige mon chiffre',
  'schema.ton-risque.tient': 'Il tient, voici pourquoi',
  'schema.ton-risque.legende.dessus': 'Au-dessus de ta limite',
  'schema.ton-risque.legende.dessous': 'Sur ta limite ou dessous',
  // compteur-du-jour (module 3): the margin of the day, light between the equity and the level ; every number is the block's.
  'schema.compteur-du-jour.marge': 'Marge {marge}',
  'schema.compteur-du-jour.solde': 'Solde',
  'schema.compteur-du-jour.equite': 'Équité',
  'schema.compteur-du-jour.niveau': 'Niveau {niveau}',
  'schema.compteur-du-jour.remise': 'Remise à zéro',
  'schema.compteur-du-jour.legende.marge': 'Ta marge, entre ton équité et le niveau',
  'schema.compteur-du-jour.legende.solde': 'Ce que ton seul solde te ferait croire',
  // plancher-qui-suit (module 3): the four evenings and three floors ; every number is the block's.
  'schema.plancher-qui-suit.vues': 'Ton plancher',
  'schema.plancher-qui-suit.vue.fixe': 'Fixe',
  'schema.plancher-qui-suit.vue.soirs': 'Il suit tes soirs',
  'schema.plancher-qui-suit.vue.equite': 'Il suit ton équité',
  'schema.plancher-qui-suit.soir': 'Soir {n}',
  'schema.plancher-qui-suit.marge': 'Marge {marge}',
  'schema.plancher-qui-suit.compte': 'Ton compte',
  'schema.plancher-qui-suit.plancher': 'Plancher',
  // rsi-divergence (module 2): the price and its RSI on the same time ; the sentences are the block's.
  'schema.rsi-divergence.titre': 'Le prix en haut, son RSI en bas, sur le même temps',
  'schema.rsi-divergence.vues': 'Ce que montre le dessin',
  'schema.rsi-divergence.vue.surachat': 'Surachat',
  'schema.rsi-divergence.vue.divergence': 'Divergence',
  'schema.rsi-divergence.prix': 'Prix',
  'schema.rsi-divergence.rsi': 'RSI {n}',
  'schema.rsi-divergence.legende.suite': 'Le RSI au-dessus de {seuil}',
  'schema.rsi-divergence.legende.prix': 'Prix\u00a0: un creux plus bas',
  'schema.rsi-divergence.legende.rsi': 'RSI\u00a0: un creux plus haut',
  // His two hand-drawn shapes, for who does not see them: what the line does, never the word the exercise asks for.
  'schema.deux-traces.0':
    "Il monte d'un seul trait jusqu'à un sommet, redescend par petites marches, remonte d'un seul trait jusqu'à un second sommet, à peine plus haut, puis redescend encore par petites marches.",
  'schema.deux-traces.1':
    "Il monte presque d'un seul trait jusqu'à un sommet, redescend d'un seul trait, remonte par petites marches jusqu'à un second sommet, un peu plus bas, puis redescend d'un seul trait.",
  // rayon-ou-ligne (module 2): the same level, drawn by the line or by the ray ; the sentences are the block's.
  'schema.rayon-ou-ligne.titre': 'Le même niveau, deux outils',
  'schema.rayon-ou-ligne.vues': 'Outil qui trace le niveau',
  'schema.rayon-ou-ligne.vue.ligne': 'Ligne horizontale',
  'schema.rayon-ou-ligne.vue.rayon': 'Rayon horizontal',
  'schema.rayon-ou-ligne.legende.point': 'Le sommet qui fait le niveau',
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
  // To approve: the badge of the exam of module 1, its name and its two sentences.
  'maitrises.badge.decide-seul': 'Décidé seul',
  'maitrises.badge.decide-seul.preuve':
    'à ton épreuve, un marché inconnu, un plan écrit, et tu as fait ce que tu avais écrit.',
  'maitrises.badge.decide-seul.demande':
    "À l'épreuve du module 1, tenir ton plan sur un marché inconnu, et tous tes objectifs sauf un.",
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
  // The end of a module in scene (salle-de-l-arche.tsx, fin-en-scene.tsx, auto-evaluation.tsx). To approve.
  'fin.quitter': 'Quitter',
  'fin.revenir': 'Revenir',
  'fin.changer': 'Changer',
  'fin.pousse': 'Pousse la pierre vers sa place. Plus tu sais le faire, plus elle entre.',
  'fin.changer-pierre': 'Une pierre à changer\u202f? Touche-la.',
  'fin.contour':
    'Le contour\u00a0: selon toi. La pierre\u00a0: selon tes réponses. Touche une pierre pour la lire.',
  'fin.temps': 'De ton avant à ton après',
  'fin.mot-si': 'si',
  'fin.mot-alors': 'alors',
  'fin.si': 'Si je vois…',
  'fin.si-vu': 'Si je vois {vu},',
  'fin.alors': 'alors…',
  'fin.phrase': 'Si je vois {vu}, alors {alors}.',
  'fin.mes-mots': 'Avec mes mots',
  'fin.je-vois': 'Je vois…',
  'fin.je': 'je…',
  'fin.pousse-moitie': 'Pousse la seconde moitié contre la première.',
  'fin.pousser-moitie': 'Pousser la seconde moitié contre la première',
  'fin.ensemble': 'Seule, une moitié tombe. Ensemble, elles tiennent.',
  // The four moments of his sentence, what he sees there, and what he may decide.
  'fin.moment.1': "Avant d'entrer",
  'fin.moment.2': 'En position',
  'fin.moment.3': 'Après une perte',
  'fin.moment.4': 'Avant de fermer',
  'fin.vu.1': 'le prix partir sans moi',
  'fin.vu.2': 'mon stop tout près',
  'fin.vu.3': "monter l'envie de me refaire",
  'fin.vu.4': 'une bougie qui me fait peur',
  'fin.suite.1.1': 'je laisse',
  'fin.suite.1.2': "j'attends la clôture",
  'fin.suite.1.3': 'je relis mon plan',
  'fin.suite.2.1': "je n'éloigne pas mon stop",
  'fin.suite.2.2': 'je relis mon plan',
  'fin.suite.2.3': "je m'éloigne de l'écran",
  'fin.suite.3.1': 'je ferme la plateforme',
  'fin.suite.3.2': 'je note ce que je ressens',
  'fin.suite.3.3': 'je relis mon plan',
  'fin.suite.4.1': "j'attends la clôture",
  'fin.suite.4.2': 'je relis mon plan',
  'fin.suite.4.3': 'je ne ferme rien par peur',
  // His letter, begun for him: each one writes its sentence in his field, he changes it as he likes.
  'fin.lettre.1': 'Lire le marché',
  'fin.lettre.2': 'Écrire mon plan',
  'fin.lettre.3': 'Tenir mon risque',
  'fin.lettre.4': 'Attendre',
  'fin.lettre.1.phrase': 'Tu sais lire le marché seul, maintenant.',
  'fin.lettre.2.phrase': "Tu écris ton plan avant d'entrer, maintenant.",
  'fin.lettre.3.phrase': 'Tu tiens ton risque, maintenant.',
  'fin.lettre.4.phrase': 'Tu sais attendre, maintenant.',
  // « Tes maîtrises » in scene (maitrises-en-scene.tsx). To approve.
  'maitrises.scene.temps': 'Glisse pour remonter le temps.',
  'maitrises.scene.remonter': 'Remonter le temps',
  'maitrises.scene.ouvrir': "Touche une famille pour l'ouvrir.",
  'maitrises.scene.aujourdhui': "Aujourd'hui",
  'maitrises.scene.le': 'Le {date}',
  'maitrises.scene.huit-fils':
    "Huit fils, huit familles. Un palier gagné, et le fil tient jusqu'à toi.",
  'maitrises.scene.prochaine': 'Prochaine étape',
  'maitrises.scene.reste': 'Il te reste {reste}.',
  'maitrises.scene.a': 'à {verbe}',
  'maitrises.scene.une': 'une famille à {verbe}',
  'maitrises.scene.plusieurs': '{n} familles à {verbe}',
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
 * between a number and « % » or « R » (« 2 R »), around the « à » between two numbers ; a narrow one before « ; ? ! ». Its words unchanged,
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
    .replace(/(\d) (?=R(?!\p{L}))/gu, `$1${INSECABLE}`)
    .replace(/(\d) à (?=\d)/g, `$1${INSECABLE}à${INSECABLE}`);
}

/** Words proposed, shown nowhere: each waits for the owner's yes, then moves to the place its comment names. */
export const A_APPROUVER = {
  // Under the field of « si... alors » (`note` of its `BlocQuestionLibre`): the admin leaves this sentence out, when the
  // entry says of all he sends that the owner can read it (`qui-lit.phrase`).
  'miroir.si-alors.qui-lit':
    "Cette phrase reste à toi. Eliott ne la voit pas dans l'app, aucun autre membre non plus.",
} as const;
