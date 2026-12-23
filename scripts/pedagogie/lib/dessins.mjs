// lib/dessins.mjs : le garde des dessins, cote TEXTE. Aucun rendu ; deux dependances, le lecteur du bloc graphique et celui
// des scenes de l'app (graphique.ts et scene.ts, purs), importes tels quels : ce que l'ecran refuserait n'entre pas.
// contrat : la liste des dessins attendus d'un module vit AVEC le cours, dessins/<module>.json : une entree par bloc
// schema, simulateur ou analogie de ses cartes, { carte, type, attributs, lignes, rendu, nombres? }. « lignes » sont les
// lignes que le composant recoit ; « rendu » est le texte qu'un membre lit dans le dessin rendu par l'app (ecrit et juge
// par juger-dessins.test.ts, que ce fichier ne sait pas rejouer : il ne rend rien) ; « nombres » sont les chiffres que le
// dessin ecrit lui-meme et que sa carte doit encore dire.
// Pourquoi ici : un garde joue A COTE du chargeur a ete perce. Un
// commit jamais juge partait en base, et le membre voyait un dessin vide, faux ou absent. La comparaison « blocs de
// dessin = liste » se fait donc dans le chargeur (construire), sur le texte qu'il stocke : un cours dont un bloc de
// dessin a change, bouge, disparu ou paru sans que la liste le dise n'entre pas.
// Deux lecteurs lisent une carte : lireCarte (apps/web/src/lib/pedagogie/lecon/schema.ts, l'ecran) et blocsDeDessin
// (ici). juger-dessins.test.ts les compare sur des cartes fictives et sur chaque carte du vrai cours.

import { lireGraphique } from '../../../apps/web/src/lib/pedagogie/graphique.ts';
import { fautesDesMots } from '../../../apps/web/src/lib/pedagogie/glossaire.ts';
import { lireScene } from '../../../apps/web/src/lib/pedagogie/scene.ts';

export const TYPES_DESSINES = ['schema', 'simulateur', 'analogie', 'graphique'];
/** Les champs que le chargeur compare (le texte) ; le test de l'app compare aussi le rendu et les nombres. */
export const CHAMPS_TEXTE = ['carte', 'type', 'attributs', 'lignes'];

const MARQUE_D_ORDRE = String.fromCharCode(0xfeff);
const RE_FRONT = new RegExp(`^${MARQUE_D_ORDRE}?---\\r?\\n[\\s\\S]*?\\r?\\n---(?:\\r?\\n|$)`);
const RE_OUVRE = /^[ \t]*:::[ \t]*([a-z][a-z-]*)(.*)$/;
const RE_FERME = /^[ \t]*:::[ \t]*$/;

const lignesLues = (texte) =>
  String(texte)
    .replace(RE_FRONT, '')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .split(/\r?\n/);

/**
 * Les noeuds d'une carte, dans l'ordre, comme lireCarte les rend : { nature: 'texte', texte } ou { nature: 'bloc', bloc:
 * { type, attributs, texte } }. Meme grammaire, memes refus (bloc imbrique, attribut mal forme, fermeture sans bloc, bloc
 * non ferme) : une carte que l'ecran refuserait leve ici aussi.
 */
export function noeudsDe(texte) {
  const out = [];
  let bloc = null;
  let para = [];
  const fermerPara = () => {
    const t = para.join('\n').trim();
    if (t) out.push({ nature: 'texte', texte: t });
    para = [];
  };
  for (const l of lignesLues(texte)) {
    const ouvre = RE_OUVRE.exec(l);
    if (bloc) {
      if (RE_FERME.test(l)) {
        const { type, attributs, lignes } = bloc;
        out.push({ nature: 'bloc', bloc: { type, attributs, texte: lignes.join('\n').trim() } });
        bloc = null;
      } else if (ouvre) throw new Error('bloc imbrique');
      else bloc.lignes.push(l);
      continue;
    }
    if (ouvre) {
      fermerPara();
      const attributs = {};
      for (const jeton of ouvre[2].trim().split(/\s+/).filter(Boolean)) {
        const m = /^([a-z][a-z0-9-]*)=(\S+)$/.exec(jeton);
        if (!m) throw new Error('attribut mal forme');
        attributs[m[1]] = m[2];
      }
      bloc = { type: ouvre[1], attributs, lignes: [] };
    } else if (RE_FERME.test(l)) throw new Error('fermeture sans bloc ouvert');
    else if (l.trim() === '') fermerPara();
    else para.push(l);
  }
  if (bloc) throw new Error('bloc non ferme');
  fermerPara();
  return out;
}

/** Les blocs de dessin d'une carte, dans l'ordre : { type, attributs, lignes }. */
export const blocsDeDessin = (texte) =>
  noeudsDe(texte).flatMap(({ bloc }) =>
    bloc && TYPES_DESSINES.includes(bloc.type)
      ? [
          {
            type: bloc.type,
            attributs: bloc.attributs,
            lignes: bloc.texte
              .split('\n')
              .map((x) => x.trim())
              .filter(Boolean),
          },
        ]
      : [],
  );

/**
 * Les refus des cartes en scene d'un module (lib/pedagogie/scene.ts, le lecteur de l'app, importe tel quel) : un moment
 * inconnu, un geste sans juste, un titre ou une phrase trop longs, des donnees que son acteur refuse, un mot du metier que
 * la scene ecrit sans qu'un moment l'explique. Une carte sans scene ne doit rien.
 */
export function refusScenes(cartes) {
  return cartes.flatMap((c) => {
    try {
      const { scene, fautes } = lireScene(noeudsDe(c.texte));
      return [...fautes, ...(scene ? fautesDesMots(scene) : [])].map((f) => `${c.carte} : ${f}`);
    } catch {
      // Une carte illisible est deja nommee par le garde des dessins.
      return [];
    }
  });
}

/**
 * Ce qu'un membre peut lire d'une carte : ni en-tete, ni commentaire, ni ligne de bloc. Une minute citee,
 * « [1224381885 74:10] », y reste : c'est la borne du nombre qui l'ecarte (un chiffre colle a « : » ou a un autre
 * chiffre n'est pas un nombre que la carte dit). Un retrait a part des minutes existait ; son mutant a survecu, il
 * ne servait plus
 * a rien : retire.
 */
const visible = (texte) =>
  lignesLues(texte)
    .join('\n')
    // Un nombre des donnees d'une scene ne se lit pas : la carte doit le dire ailleurs.
    .replace(/^[ \t]*:::[ \t]*scene\b[\s\S]*?^[ \t]*:::[ \t]*$/gm, '')
    .split('\n')
    .filter((l) => !/^[ \t]*:::/.test(l))
    .join('\n');

const cle = (d, champs) =>
  JSON.stringify([
    d.rang,
    ...champs.map((c) => (c === 'attributs' ? Object.entries(d.attributs).sort() : (d[c] ?? null))),
  ]);
const nom = (d) => `${d.carte} ${d.type} ${d.attributs.id ?? '(sans id)'}`;
/** Chaque bloc avec son rang parmi les dessins de SA carte, dans l'ordre donne (l'ordre des cartes entre elles est libre). */
const ranges = (blocs) => {
  const vus = new Map();
  return blocs.map((d) => {
    const rang = vus.get(d.carte) ?? 0;
    vus.set(d.carte, rang + 1);
    return { ...d, rang };
  });
};

/**
 * Ce qui differe entre la liste d'un module et les blocs lus dans ses cartes, sur les champs donnes ; vide quand ce
 * sont les memes blocs, chacun une fois, dans le meme ordre a l'interieur de chaque carte. Un bloc retouche, passe
 * dans une autre carte, supprime, ajoute, dont un attribut change, ou qui change de place parmi les dessins de sa
 * carte (deux dessins echanges passaient), est nomme des deux cotes.
 * Limite dite : un dessin qui glisse d'un paragraphe sans croiser un autre dessin garde son rang ; le diff de la carte
 * le montre, pas cette liste.
 */
export function ecartsALaListe(attendus, lus, champs = CHAMPS_TEXTE) {
  const [A, L] = [ranges(attendus), ranges(lus)];
  const ecarts = [];
  const reste = L.map((d) => cle(d, champs));
  for (const a of A) {
    const i = reste.indexOf(cle(a, champs));
    if (i < 0) ecarts.push(`${nom(a)} : attendu par la liste, absent, change ou deplace`);
    else reste.splice(i, 1);
  }
  const attendu = A.map((d) => cle(d, champs));
  for (const l of L) {
    const i = attendu.indexOf(cle(l, champs));
    if (i < 0) ecarts.push(`${nom(l)} : bloc neuf, change ou deplace, pas dans la liste`);
    else attendu.splice(i, 1);
  }
  return ecarts;
}

/** La liste d'un module, lue de son JSON ; null si elle n'a pas la forme du contrat (jamais devinee). */
export function lireListe(texte) {
  let l;
  try {
    l = JSON.parse(texte);
  } catch {
    return null;
  }
  const chaines = (t) => Array.isArray(t) && t.every((x) => typeof x === 'string');
  const ok =
    Array.isArray(l) &&
    l.every(
      (d) =>
        d !== null &&
        typeof d === 'object' &&
        typeof d.carte === 'string' &&
        TYPES_DESSINES.includes(d.type) &&
        d.attributs !== null &&
        typeof d.attributs === 'object' &&
        !Array.isArray(d.attributs) &&
        chaines(Object.values(d.attributs)) &&
        chaines(d.lignes) &&
        typeof d.rendu === 'string' &&
        (d.nombres === undefined ||
          (chaines(d.nombres) && d.nombres.every((n) => /^[0-9]+$/.test(n)))),
    );
  return ok ? l : null;
}

/**
 * Les refus d'UN module, sur le texte seul. cartes : [{ carte: '<nom>.md', texte }], comme le chargeur les stocke ;
 * liste : ce que rend lireListe, null si illisible, undefined si le fichier est absent.
 * Un module sans aucun bloc de dessin et sans liste ne doit rien (les cartes d'avant ce garde). Des qu'un bloc existe,
 * ou des que la liste existe, les deux doivent dire la meme chose.
 * ponytail : effacer TOUS les blocs de dessin d'un module ET sa liste passe ; deux gestes voulus, que le diff du depot
 * du cours montre. Exiger une liste de tout module a cartes fermerait cela, au prix de toutes les cartes fictives.
 */
export function refusDessins(cartes, liste) {
  const refus = [];
  const lus = [];
  for (const c of cartes) {
    try {
      for (const b of blocsDeDessin(c.texte)) {
        lus.push({ carte: c.carte, ...b });
        if (b.type === 'graphique')
          for (const f of lireGraphique(b.attributs, b.lignes.join('\n')).fautes)
            refus.push(`${nom({ carte: c.carte, ...b })} : ${f}`);
      }
    } catch (e) {
      refus.push(`${c.carte} : carte illisible (${e.message})`);
    }
  }
  if (liste === undefined) return lus.length ? [...refus, 'liste des dessins absente'] : refus;
  if (liste === null) return [...refus, 'liste des dessins illisible'];
  refus.push(...ecartsALaListe(liste, lus));
  for (const d of liste)
    for (const n of d.nombres ?? []) {
      const c = cartes.find((x) => x.carte === d.carte);
      // « 74 » n'est ni dans « 174 », ni dans « 74,9 », ni dans « 0,74 », ni dans une minute ecrite « 74:10 » ou « 12:74 ».
      if (c && !new RegExp(`(?<![0-9,.:])${n}(?![0-9:]|[,.][0-9])`).test(visible(c.texte)))
        refus.push(`${nom(d)} : la carte ne dit plus ${n}`);
    }
  return refus;
}
