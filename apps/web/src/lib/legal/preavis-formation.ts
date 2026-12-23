import { localDateOf } from '@/lib/checkin/timezone';
import { PUBLICATION } from '@/lib/pedagogie/parcours';

/**
 * The one source of the legal texts of the formation and of the consent screen of a test account.
 *
 * Closed, the three legal pages render exactly the live text, the 14-day promise of privacy section 8 and of terms
 * section 10 included: the second notice announces its removal, which takes effect at the opening only, at least 15
 * days after that notice; once `ouverte_le` has passed (`lireTextesLegaux`), they show the new texts below, the two
 * notice sentences `PRIVACY.s8Notice` and `TERMS.s10Notice` included. The consent screen quotes them in
 * its detail (`DETAIL_DES_TEXTES`). Every sentence of `PRIVACY`, `PRIVACY_SECTION_9`, `AI_DISCLOSURE`, `TERMS`,
 * `TESTER_CONSENT` and of the corrected passages of sections 4 and 6 was accepted word for word by the owner: a word
 * changed is a new question to him. Never write one of these sentences anywhere else in the repository.
 */

/** The date at the top of the three pages once open: the Paris day of `ouverte_le`, never guessed. */
export function openingDay(ouverteLe: Date | null): string {
  if (!ouverteLe) throw new Error('formation open without ouverte_le');
  return localDateOf(ouverteLe, 'Europe/Paris');
}

/** `text` cut around `word`, which must appear exactly once, so a page sets `word` in bold as the live text does. */
export function aroundWord(text: string, word: string): [string, string] {
  const [before, after, ...rest] = text.split(word);
  if (before === undefined || after === undefined || rest.length > 0) {
    throw new Error(`"${word}" must appear exactly once`);
  }
  return [before, after];
}

// Corrected passages of the privacy policy (E2, E3, E4): shown once open only. Section 4 « Compte supprimé » and
// section 6 « Effacement » are in `DETAIL_DES_TEXTES`, in their approved wording, and so is
// section 4 « Sauvegardes Postgres chiffrées », approved once the facts behind it were read.

/** Section 4, « Compte supprimé »; the page sets « 30 jours » in bold, as the live text does. */
export const PRIVACY_DELETED_ACCOUNT =
  'tu peux annuler ta suppression depuis ta page Compte pendant au moins 24 h. Ensuite, au prochain nettoyage quotidien, ton e-mail, ton nom et ton mot de passe sont effacés de ton compte et la connexion est bloquée. Puis ton compte et ses données, ta photo comprise, sont effacés au premier nettoyage quotidien au moins 30 jours plus tard, sauf les logs d’audit, détachés de ton compte, qui suivent leur propre durée (ci-dessous).';

/** Section 4, « Sauvegardes Postgres chiffrées »: the approved sentence, word for word. */
export const PRIVACY_BACKUPS =
  'gardées 8 à 9 jours sur le serveur, et seulement pour reprendre après un incident ; une copie chiffrée part chaque jour vers un stockage distant, qui l’efface au bout de 30 jours. Une donnée effacée de la base disparaît donc des sauvegardes quand la dernière copie qui la contient est effacée, 30 jours plus tard.';

/** Section 6, « Effacement », the sentence after the link. */
export const PRIVACY_ERASURE =
  'Tu peux annuler ta suppression pendant au moins 24 h depuis ta page Compte. Ensuite, au prochain nettoyage quotidien, ton e-mail, ton nom et ton mot de passe sont effacés de ton compte. Puis ton compte et ses données, ta photo comprise, sont effacés au premier nettoyage quotidien au moins 30 jours plus tard (les logs d’audit, détachés de ton compte, suivent leur propre durée).';

/** The consent screen of a test account at its first entry (P6): the words the owner approved. */
export const TESTER_CONSENT = {
  title: 'Tu testes la formation en avant-première',
  body: 'Merci de m’aider à la rendre parfaite. Tu entres avant les autres membres. Dès maintenant, l’app garde ce que tu fais dans la formation ; juste avant ta première carte, elle te demandera si elle peut aussi noter comment tu lis, regardes les vidéos et réponds ; et tu retrouves tout dans ton export. Le détail exact est juste en dessous. Si tu préfères attendre, choisis « Pas maintenant » : tu pourras revenir ici quand tu veux. Si tu ne reviens pas, tu entreras avec tous les membres, à l’ouverture.',
  accept: 'D’accord, j’entre',
  later: 'Pas maintenant',
} as const;

/**
 * The block under « Accueil » of a member the formation keeps paused (B3 bis, P9): the mark `pause`, after a first
 * opening, for a member who had started. The navigation bar shows it, with no link. Words approved: the block stays
 * as it was, unchanged by the removal of the notice.
 */
export const PAUSE_BLOCK = {
  title: 'La formation est en pause.',
  reason:
    'Tout ce que tu as fait est gardé. Tu reprendras exactement où tu t’es arrêté dès qu’elle rouvre.',
} as const;

/**
 * Privacy policy (`/legal/privacy`): the new texts of sections 2, 3, 4, 5, 6, 7 and the title of the new section 9,
 * shown once open only. The page sets « que » of `collects` in bold, and the first word of `vimeo`, as the live text
 * does for the line and for the neighbours of that one.
 */
export const PRIVACY = {
  collects:
    'Fxmily ne collecte que ce qui sert à fonctionner, à t’accompagner et à améliorer la formation :',
  vimeoNotice:
    'À savoir : les vidéos de la formation passent par le lecteur de Vimeo, un service extérieur, réglé pour ne pas te suivre (détail en section 5).',
  dataItemLabel: 'Parcours de formation',
  dataItemText:
    'ce que tu fais dans la formation, détaillé en section 9. Base légale : exécution du contrat ; ton accord pour le suivi de ta lecture, de tes vidéos et de la façon dont tu réponds, que tu peux retirer à tout moment.',
  purposesCount: 'Quatre finalités',
  purpose4: '(4) le parcours de formation et l’amélioration du cours, détaillés en section 9',
  retention: 'tant que ton compte existe',
  vimeo:
    'Vimeo (États-Unis ; Vimeo indique participer au cadre de protection des données UE-États-Unis, que la Commission européenne a jugé adéquat le 10 juillet 2023) : héberge et lit les vidéos de la formation, et les replays des réunions. Dans la formation, le lecteur est réglé sur « ne pas suivre » : Vimeo n’y pose pas ses cookies de suivi et, selon sa documentation, n’y collecte pas de statistiques sur ta lecture. Restent des cookies de sécurité contre les robots, posés pour Vimeo par Cloudflare, et Vimeo reçoit ton adresse IP pour t’envoyer la vidéo. Son lecteur peut aussi charger des fichiers de Google (pour envoyer la vidéo vers une télévision) : Google ne pose pas de cookie, mais reçoit ton adresse IP.',
  exportItem: 'et ton parcours de formation (section 9)',
  rightsTitle: 'Rectification, effacement d’une réponse précise & opposition',
  noCard: 'Aucune carte bancaire n’est stockée par Fxmily : l’app ne prend aucun paiement.',
  s8Notice:
    'Toute évolution importante de cette politique t’est annoncée par e-mail, raisonnablement à l’avance, avant de s’appliquer.',
  section9Title: 'Le parcours de formation',
} as const;

/** A paragraph of the new section 9: its lead words, its text, then an optional list and a closing sentence. */
export interface BlocDuTexte {
  lead: string;
  text: string;
  items?: readonly string[];
  after?: string;
}

/**
 * The line of the déroulé (`lib/pedagogie/deroule.ts`), how a member answers, accepted word for word after the rest
 * of section 9: its own constant, so its test pins it apart (C1).
 */
export const PRIVACY_SECTION_9_DEROULE =
  'la façon dont tu réponds, si tu l’as accepté (« Tes choix », plus bas), à chaque réponse écrite et à chaque question : par exemple le temps que tu prends, tes pauses, combien de fois tu effaces, colles ou changes de choix, et si tu quittes la page avant d’envoyer ; jamais les mots que tu effaces, ni le choix que tu abandonnes ;';

/** The line of the replay report, on the page only once module 4 is published. */
export const PRIVACY_SECTION_9_REPLAY =
  'ton compte rendu de replay des modules 4 et 5 : ton avant, gardé tel quel une fois scellé, ton après et, si tu le donnes, comment le replay s’est fini ; ce dernier choix n’est jamais une note ;';

/** Privacy policy, the new section 9 « Le parcours de formation », in full. */
export const PRIVACY_SECTION_9: readonly BlocDuTexte[] = [
  {
    lead: 'Ce que l’app garde.',
    text: 'Quand tu suis la formation, l’app garde ce que tu y fais :',
    items: [
      'où tu en es : les étapes que tu as franchies, et la vidéo que tu déclares avoir déjà vue ;',
      'ce que tu écris : tes réponses aux cartes et aux questions ouvertes (par exemple ton « avant » et ton « après », ta phrase « si... alors », ta lettre, ton retour de séance), et le lien de ton graphique si tu en donnes un ;',
      'tes réponses aux questions : ton choix aux questions posées à l’ouverture du module, avant la vidéo, et, pour chaque question du test, de la vidéo et de tes révisions, la réponse que tu as choisie, si elle était juste, et le temps que tu as mis à répondre ;',
      'à chaque question du test, de la vidéo et de tes révisions, à quel point tu étais sûr de ta réponse (« Je devine », « Plutôt sûr » ou « Certain ») ; et, après une erreur, la raison que tu en donnes, si tu en donnes une ;',
      'tes auto-évaluations ;',
      'tes essais dans les exercices : par exemple ce que tu règles, ce que tu prédis avant de voir le résultat, et où tu ranges les exemples ;',
      ...(PUBLICATION.has('comprehension-de-marche') ? [PRIVACY_SECTION_9_REPLAY] : []),
      PRIVACY_SECTION_9_DEROULE,
      'la façon dont tu lis et regardes, si tu l’as accepté (« Tes choix », plus bas) : combien de temps chaque carte reste à l’écran (après 5 minutes sans aucun geste de ta part, l’app arrête de compter), jusqu’où tu la fais défiler et si tu remontes, l’heure de ton dernier geste, et si tu as quitté la page, si tu l’as cachée ou si tu n’as plus rien touché ; la même chose quand tu ouvres un test ou une révision, même si tu pars sans envoyer ; pour chaque vidéo, les passages regardés et le temps que ça t’a pris, tes pauses et la durée de la plus longue, tes sauts en avant et en arrière, l’endroit où tu t’arrêtes, si tu vas jusqu’au bout, et si la page était à l’écran ou cachée (derrière un autre onglet, par exemple) ;',
      'la date et l’heure de chacun de ces gestes, et, si tu as accepté le suivi, si tu étais sur un téléphone ou un ordinateur.',
    ],
    after:
      'Pour franchir certaines étapes, il faut écrire une réponse ; ce que tu y écris, c’est toi qui le choisis.',
  },
  {
    lead: 'Ce que l’app ne garde pas.',
    text: 'Un texte que tu tapes sans l’envoyer reste dans l’onglet de ton navigateur : il n’est jamais envoyé à l’app. L’app ne garde ni les mouvements de ta souris, ni l’endroit où tu cliques ou touches l’écran, ni ce que tu fais dans tes autres onglets. De Vimeo, elle ne reçoit que ce que fait la vidéo dans la page (lecture, pause, saut, fin) : rien d’autre de ce que Vimeo sait de toi.',
  },
  {
    lead: 'À quoi ça sert, et qui le voit.',
    text: 'Tes réponses (avec ta certitude et le temps de chaque réponse) et tes essais servent à te montrer où tu en es, à te remontrer ce que tu as écrit (ton « avant » à côté de ton « après »), à corriger tes réponses au test, à choisir tes révisions, et à garder ton travail pour que rien ne se perde : tu le retrouves dans ton export. Base légale : l’exécution du contrat, parce que ces données font fonctionner ton parcours. La raison que tu donnes à une erreur, si tu en donnes une, ne change ni tes révisions ni où tu en es : elle est gardée avec ta réponse, tu la retrouves dans ton export, et elle servira au bilan détaillé de ta progression que l’app te montrera plus tard. Base légale : l’exécution du contrat, comme ta réponse. La façon dont tu lis, regardes et réponds sert à reprendre ta vidéo où tu l’as laissée, à voir où tu hésites et où tu bloques pour t’aider, à améliorer le cours, et à préparer le bilan détaillé de ta progression que l’app te montrera plus tard. Base légale : ton accord, demandé avant ta première carte ; tu peux le retirer à tout moment, dans « Tes choix », et ton cours reste le même. Tes réponses te servent d’abord à toi. Eliott, qui gère l’app, peut aussi lire tout cela pour t’accompagner ; aucun autre membre ne le voit. Rien de tout cela ne fait bouger ton score comportemental.',
  },
  {
    lead: 'Si un texte que tu envoies contient des mots de détresse.',
    text: 'L’app t’affiche aussitôt des numéros d’aide. Pour reconnaître ces mots, un filtre automatique lit le texte au moment où tu l’envoies, et relit tes textes quand tu rouvres la page où tu les as écrits, ou quand l’app te les remontre. Il ne sert qu’à te protéger : t’afficher ces numéros et, à ce moment-là, ne pas t’inviter à trader seul. Il ne garde rien. Base légale : la protection de ton intérêt vital (article 6 du RGPD). L’app ne signale rien à personne et n’alerte personne quand tu écris : si tu ne vas pas bien, appelle un de ces numéros. Ton texte, lui, est gardé comme tes autres réponses, et tu peux demander à Eliott de l’effacer (section 6).',
  },
  {
    lead: 'Ce que l’app calcule.',
    text: 'Où tu en es sur chaque notion (non travaillée, en cours, acquise, à revoir), la date où elle est devenue acquise, si une révision t’attend, pour chaque vidéo, le total de ce que tu as regardé, et, dans « Tes maîtrises », les paliers, les badges et le niveau que tu as gagnés, avec leur date. C’est une donnée personnelle : tu la retrouves dans ton export, dans une partie à part. Quand tu te trompes à certaines questions de révision, l’app garde aussi l’idée que vise la réponse choisie, pour t’en reposer une proche et repérer si tu la choisis une deuxième fois. L’app calcule aussi les points du cours à reprendre avec Eliott avant un appel : là où tu t’es trompé en étant certain, où tu as choisi deux fois la même idée fausse, où tu as dit ne pas comprendre, ne pas être d’accord, avoir oublié ou être allé trop vite, où tu as vu juste en devinant, où un point ne tient pas encore, et, si tu n’as rien fait dans la formation depuis une semaine, le module, l’étape et la carte où tu t’es arrêté ; et, seulement si tu as accepté le suivi, ce que tu as vu sans le comprendre, ce que tu as passé vite avant de te tromper (le temps passé sur une carte et jusqu’où tu l’as fait défiler, la part vue et les sauts en avant dans une vidéo), le passage d’une vidéo où tu reviens quand tu bloques, et les cartes où tu remontes plusieurs fois. Ils ne sont pas gardés à part : l’app les recalcule quand Eliott ouvre ta page, ce que note une ligne de journal, et quand tu demandes ton export, où tu les retrouves. Ce n’est ni une note ni un classement, et aucun autre membre ne les voit.',
  },
  {
    lead: 'Combien de temps.',
    text: 'Tant que ton compte existe. Quand il est effacé (section 4), ces données le sont avec lui. Pour faire corriger ou effacer une réponse précise, écris à fxeliott@fxmily.fr : tu reçois une réponse au plus tard un mois après (section 6). La façon dont tu lis, regardes et réponds est effacée plus tôt si tu retires ton accord (« Tes choix », plus bas).',
  },
  {
    lead: 'Le même cours, tes propres révisions.',
    text: 'Le cours est le même pour chaque membre. Ce qui t’est propre, ce sont tes révisions : quand tu t’es trompé sur un point, ou que tu as vu juste en devinant, une question sur ce point revient plus tard, jusqu’à ce que tes dernières réponses y soient justes, sans « Je devine ». Si tu t’es trompé en étant certain, elle revient encore une fois, même après une réponse juste, pour vérifier que c’est bien corrigé. Un point que tu sais revient aussi, de temps en temps, pour vérifier qu’il tient. Un point dont tu as lu la carte, et qu’aucune question à plus de deux choix ne t’a encore demandé, peut aussi revenir, au plus tôt sept jours après. Deux questions au plus par 24 heures, et aucun rappel envoyé : elles t’attendent dans la formation. L’app les choisit avec une règle fixe, la même pour tous, sans IA, et te dit pourquoi chacune revient.',
  },
  {
    lead: 'Tes choix.',
    text: 'Tu peux arrêter tes révisions. Et l’app ne note la façon dont tu lis, regardes et réponds que si tu l’acceptes. Les deux se règlent dans la formation : tu les vois avant de commencer, puis en bas de la page Formation, sous « Tes choix », et tu peux changer d’avis quand tu veux. Si tu retires ton accord, l’app arrête de noter, et efface ce qu’elle avait noté. Dans tous les cas, le cours reste le même. Tes réponses, ta certitude et le temps de chaque réponse restent gardés.',
  },
];

/**
 * Whether section 9 says that the distress filter reads his texts again when the app shows them: only then does the
 * mirror read more than his sentence « si... alors » (fin-du-module.ts), and only then may the formation open to all
 * (`ouverture-core.ts`). The sentence is looked for itself: reworded, or taken out, it opens nothing.
 */
export const relectureAnnoncee = (section9: readonly BlocDuTexte[] = PRIVACY_SECTION_9): boolean =>
  JSON.stringify(section9).includes('et relit tes textes ');

/** AI disclosure (`/legal/ai-disclosure`): the sentence added to « Filtre de routage de crise ». */
export const AI_DISCLOSURE = {
  crisisFilter:
    'Dans la formation, l’app ne marque ni ne signale rien : voir la politique de confidentialité, section 9.',
} as const;

/** Terms (`/legal/terms`): the new texts of §1, §2, §3, §4, §5, §7 and §10. */
export const TERMS = {
  s1: 'Elle contient aussi un parcours de formation, prévu en 7 modules, qui s’ouvrent un par un.',
  s2NoSignal: 'Aucun signal',
  s2Scope: 'Les fiches et le suivi portent uniquement sur',
  s2Paragraph:
    'La formation enseigne une méthode pour analyser le marché et décider seul. Ce sont des connaissances générales, les mêmes pour tous : jamais un signal, ni un conseil adapté à ta situation sur ce que tu dois acheter ou vendre.',
  s3Adults: 'Fxmily est réservé aux personnes majeures (18 ans ou plus).',
  s4Line:
    'ne pas redistribuer publiquement les contenus de la formation (vidéos, cartes, exercices) ;',
  s5Owner: 'les paraphrases Mark Douglas, les contenus de la formation et les marques Fxmily',
  s7Deletion:
    'Tu peux annuler ta suppression pendant au moins 24 h ; ensuite ton compte et ses données sont effacés 30 jours plus tard au moins (politique de confidentialité, section 4).',
  s10Head:
    'Fxmily évolue : des outils et des contenus peuvent s’y ajouter pour mieux t’accompagner.',
  s10Notice:
    'Toute modification importante de ces conditions t’est annoncée par e-mail, raisonnablement à l’avance, avant de s’appliquer.',
} as const;

// ---------------------------------------------------------------------------------------------------------------
// The detail under the consent screen of a test account (`app/(pedagogie)/formation/accord/page.tsx`): what changes
// in each legal page once open, every new text quoted from the constants above.
// ---------------------------------------------------------------------------------------------------------------

export const DETAIL_DES_TEXTES_TITRE = 'Le détail exact de ce qui change';
export const DETAIL_DES_TEXTES_FIN =
  'La date en haut des pages modifiées sera celle du jour de l’ouverture.';

/** A section of the detail: its title, then one line of change, or the new section quoted as one block. */
export interface SectionDuDetail {
  title: string;
  text?: string;
  blocks?: readonly BlocDuTexte[];
}

export interface PageDuDetail {
  title: string;
  sections: readonly SectionDuDetail[];
}

/** What changes in each page, every new text quoted from the constants above. */
export const DETAIL_DES_TEXTES: readonly PageDuDetail[] = [
  {
    title: 'Politique de confidentialité',
    sections: [
      {
        title: 'Section 2, « Quelles données on collecte »',
        text: `« Fxmily ne collecte que ce qui sert à fonctionner : » devient « ${PRIVACY.collects} ». La liste gagne : « ${PRIVACY.dataItemLabel} : ${PRIVACY.dataItemText} » Une phrase ajoutée : « ${PRIVACY.vimeoNotice} »`,
      },
      {
        title: 'Section 3, « Pourquoi ces données »',
        text: `« Trois finalités » devient « ${PRIVACY.purposesCount} », et la liste gagne : « ${PRIVACY.purpose4} ».`,
      },
      {
        title: 'Section 4, « Combien de temps on les garde »',
        text: `« tant que tu es membre » devient « ${PRIVACY.retention} ».`,
      },
      {
        title: 'Section 5, « Sous-traitants (article 28 RGPD) »',
        text: `La liste gagne : « ${PRIVACY.vimeo} »`,
      },
      {
        title: 'Section 6, « Tes droits RGPD »',
        text: `La liste de ce que contient ton export gagne : « ${PRIVACY.exportItem} ». « Rectification & opposition » devient « ${PRIVACY.rightsTitle} ».`,
      },
      {
        title: 'Sections 4 et 6 : des passages corrigés',
        text: 'Ces passages disaient mal ce que l’app fait déjà : ils sont corrigés pour dire exactement ce qu’elle fait, et rien ne change dans la façon dont tes données sont gardées ou effacées.',
      },
      {
        title: 'Section 4, « Compte supprimé »',
        text: `« soft-delete immédiat (PII scrubbée, login bloqué), puis purge définitive sous 30 jours. Tu peux annuler ta suppression dans les 24h via un lien email. » devient « ${PRIVACY_DELETED_ACCOUNT} »`,
      },
      {
        title: 'Section 4, « Sauvegardes Postgres chiffrées »',
        text: `« 30 jours en R2 cross-région. Une demande d’effacement RGPD purge les sauvegardes au prochain cycle (≤ 30 jours). » devient « ${PRIVACY_BACKUPS} »`,
      },
      {
        title: 'Section 6, « Effacement »',
        text: `« Soft-delete immédiat, hard-delete sous 30 jours, fenêtre d’annulation 24h par email. » devient « ${PRIVACY_ERASURE} »`,
      },
      {
        title: 'Section 7, « Sécurité »',
        text: `« Aucune carte bancaire n’est stockée par Fxmily V1 (formation hors-app). » devient « ${PRIVACY.noCard} »`,
      },
      {
        title: 'Section 8, « Modifications »',
        text: `« Toute évolution matérielle de cette politique est annoncée par email aux membres actifs avec un préavis de 14 jours minimum. » devient « ${PRIVACY.s8Notice} »`,
      },
      { title: `Section 9, nouvelle : « ${PRIVACY.section9Title} »`, blocks: PRIVACY_SECTION_9 },
    ],
  },
  {
    title: 'Transparence IA',
    sections: [
      {
        title: '« Filtre de routage de crise »',
        text: `Une phrase ajoutée : « ${AI_DISCLOSURE.crisisFilter} »`,
      },
    ],
  },
  {
    title: 'Conditions d’utilisation',
    sections: [
      { title: '§1 Objet', text: `Une phrase ajoutée : « ${TERMS.s1} »` },
      {
        title: '§2 Posture éducative',
        text: `« Aucun setup » devient « ${TERMS.s2NoSignal} ». « Les contenus diffusés portent uniquement sur » devient « ${TERMS.s2Scope} ». Un paragraphe s’ajoute après la liste : « ${TERMS.s2Paragraph} »`,
      },
      { title: '§3 Accès', text: `Une phrase ajoutée : « ${TERMS.s3Adults} »` },
      { title: '§4 Tes engagements', text: `Une ligne ajoutée : « ${TERMS.s4Line} ».` },
      {
        title: '§5 Propriété intellectuelle',
        text: `« les paraphrases Mark Douglas et les marques Fxmily » devient « ${TERMS.s5Owner} ».`,
      },
      {
        title: '§7 Suspension & résiliation',
        text: `« Soft-delete immédiat, hard-delete sous 30 jours. » devient « ${TERMS.s7Deletion} »`,
      },
      {
        title: '§10 Modifications',
        text: `Une phrase ajoutée en tête : « ${TERMS.s10Head} » Puis « Toute modification matérielle des présentes CGU est annoncée par email aux membres actifs avec un préavis de 14 jours minimum. » devient « ${TERMS.s10Notice} »`,
      },
    ],
  },
];
