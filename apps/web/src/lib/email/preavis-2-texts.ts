import {
  DETAIL_DES_TEXTES,
  DETAIL_DES_TEXTES_FIN,
  type BlocDuTexte,
} from '@/lib/legal/preavis-formation';

/**
 * The words of the second notice to the members, copied word for word from the approved text: a word changed
 * here needs a new approval. The detail
 * is never written here: it is made from `DETAIL_DES_TEXTES`, the one source the legal pages and the consent screen
 * read too. `{date}` is the earliest opening day, already written out (« 22 décembre 2026 »).
 */
export const PREAVIS2_SUBJECT = 'La formation arrive, et ce qui change depuis novembre';
const PREVIEW =
  "Le module 1 ouvre au plus tôt le {date}. Ce que l'app gardera, et ce que tu choisis.";
const BODY: readonly string[] = [
  "En novembre, je t'annonçais la formation dans l'app au plus tôt le 28 novembre. Elle arrive un peu plus tard : je préfère qu'elle soit prête plutôt qu'à l'heure. Le module 1 ouvrira au plus tôt le {date}, les 6 autres ensuite, un par un. Je te dis le jour exact dès qu'il est fixé. C'est toujours compris dans Fxmily : rien à payer en plus.",
  "Comme promis, je te préviens 14 jours avant ce qui change. Depuis mon mail de novembre, j'ai ajouté des choses. Voici ce qu'elles changent pour toi.",
  "Ce que tu choisis. Mon mail de novembre disait que l'app ne note pas que tu as lu une carte, ni où tu t'es arrêté dans une vidéo. Sans ton accord, ça reste vrai. Avec ton accord, elle notera comment tu lis, regardes et réponds : le temps passé sur chaque carte, les passages que tu regardes dans chaque vidéo et où tu t'arrêtes, tes pauses quand tu réponds et combien de fois tu effaces ou changes de choix. Jamais les mots que tu effaces. C'est éteint au départ : l'app te pose la question avant ta première carte. Tu changes d'avis quand tu veux, dans « Tes choix ». Si tu retires ton accord, elle arrête et efface ce qu'elle avait noté. Ton cours reste le même dans tous les cas.",
  "Ce qui est gardé avec tes réponses. À chaque question, l'app garde aussi le temps que tu as mis et à quel point tu étais sûr (« Je devine », « Plutôt sûr » ou « Certain »). Après une erreur, tu peux en donner la raison si tu veux : elle est gardée avec ta réponse.",
  "Tes révisions. Mon mail disait aussi que rien ne s'adapte à ton profil. Le cours reste le même pour tous, mais tes révisions sont à toi : quand tu te trompes sur un point, ou que tu vois juste en devinant, il revient plus tard, jusqu'à ce que tes réponses y soient justes. Deux questions au plus par 24 heures, aucun rappel envoyé, une règle fixe, la même pour tous, sans IA. Tu peux les arrêter.",
  'Les vidéos passent par le lecteur de Vimeo, réglé pour ne pas te suivre.',
  "Une dernière chose change : la façon dont je te préviens. Jusqu'ici, mes pages promettaient un e-mail 14 jours avant tout changement important. À partir de l'ouverture de la formation, je te préviendrai toujours par e-mail, raisonnablement à l'avance, avant qu'un changement important s'applique. Tu seras toujours prévenu avant ; je retire seulement le délai fixe, pour pouvoir ajouter plus vite ce qui t'aide.",
  "Tout ça te sert d'abord à toi. Je peux le lire pour t'accompagner ; aucun autre membre ne le voit. Tu peux tout exporter, ou supprimer ton compte, quand tu veux depuis ta page Compte. Le reste de mon mail de novembre tient toujours, et rien ne change dans ton journal, tes check-ins et leurs données. Le détail exact est en dessous.",
  "Ce qui t'attend : le module 1, « Indépendance et éducation ». Des cartes courtes, des vidéos, et des exercices où tu fais, pas seulement où tu regardes. Il t'entraîne à juger un trade sur ton plan, jamais sur son résultat. Et tu vois où tu en es sur chaque notion, jusqu'à ce qu'elle soit acquise.",
  'Une question, ou un point qui te gêne ? Écris-moi à fxeliott@fxmily.fr.',
];
export const PREAVIS2_SIGNATURE = 'Eliott';
export const PREAVIS2_DETAIL_INTRO =
  'Voici ce qui changera dans tes pages légales le jour de l’ouverture, comparé à ce qu’elles disent aujourd’hui : chaque nouveau texte entre guillemets y sera mot pour mot. Ce détail remplace celui de mon mail de novembre. Garde ce mail : c’est ta copie.';

const fill = (text: string, date: string) => text.split('{date}').join(date);

export function preavis2Preview(date: string): string {
  return fill(PREVIEW, date);
}

export function preavis2Greeting(firstName: string | null): string {
  return firstName ? `Salut ${firstName},` : 'Salut,';
}

export function preavis2Body(date: string): string[] {
  return BODY.map((p) => fill(p, date));
}

/** A line of the quoted section 9: its lead words, or an item of a list. */
export interface QuotedLine {
  lead?: string;
  text: string;
  item?: boolean;
}

/** The new section 9 as one quotation: « before its first words, » after its last ones. */
export function quotedLines(blocks: readonly BlocDuTexte[]): QuotedLine[] {
  const lines: QuotedLine[] = blocks.flatMap((b) => [
    { lead: b.lead, text: b.text },
    ...(b.items ?? []).map((text) => ({ text, item: true })),
    ...(b.after ? [{ text: b.after }] : []),
  ]);
  const first = lines[0];
  const last = lines[lines.length - 1];
  if (first?.lead) first.lead = `« ${first.lead}`;
  if (last) last.text = `${last.text} »`;
  return lines;
}

/** A section of the detail on one line, « title : change », as the approved text writes it. */
export function sectionLine(s: { title: string; text?: string }): string {
  return s.text ? `${s.title} : ${s.text}` : s.title;
}

/** The detail as plain text, from the one source: intro, each page, each section, the closing sentence. */
export function preavis2DetailText(): string {
  const out: string[] = [PREAVIS2_DETAIL_INTRO];
  for (const page of DETAIL_DES_TEXTES) {
    out.push('', page.title);
    for (const s of page.sections) {
      out.push('', sectionLine(s));
      for (const line of s.blocks ? quotedLines(s.blocks) : []) {
        out.push(
          line.item ? `- ${line.text}` : line.lead ? `${line.lead} ${line.text}` : line.text,
        );
      }
    }
  }
  out.push('', DETAIL_DES_TEXTES_FIN);
  return out.join('\n');
}
