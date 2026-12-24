// lib/sous-titres.mjs : les paroles minutees d'une video, coupees en sous-titres. PUR : ni disque, ni reseau, ni horloge.
// contrat : au plus deux lignes de 42 signes, de 1 a 7 secondes, coupees aux respirations de la phrase, jamais apres un mot
// qui en appelle un autre (un article, une preposition, un nombre et son unite). Ce qu'il dit n'est jamais reecrit : la
// suite des mots des sous-titres est celle des paroles, aux corrections du fichier de corrections pres.
// Lu par sous-titres.mjs (l'outil qui ecrit) et par chargeur.mjs (qui refuse ce qui sort de ces bornes).

export const SIGNES_MAX = 42;
export const LIGNES_MAX = 2;
export const DUREE_MIN_MS = 1000;
export const DUREE_MAX_MS = 7000;
/** Un trou plus court que cela entre deux sous-titres clignoterait : le premier tient jusqu'au suivant. */
const TROU_MIN_MS = 400;
/** Un sous-titre reste un peu apres le dernier mot, tant que le suivant n'arrive pas. */
const RESTE_MS = 600;
/** Le nom masque d'une personne, tel que les paroles le portent, et tel qu'un membre le lit. */
const MASQUES = new Map([
  ['[membre]', '[prénom]'],
  ['[intervenant]', '[prénom]'],
]);

/**
 * Ce que l'ecran dit a la place des paroles d'une autre personne qu'Eliott dans un replay : jamais ses mots, meme sans
 * son nom, meme lus tout haut depuis le chat. « doute » : rien ne dit qui parle, le passage
 * part sans un mot, et l'ecran n'affirme rien.
 */
export const DIT_MEMBRE = {
  question: 'Un membre pose une question.',
  parole: 'Un membre parle.',
  doute: null,
};

const FINE = String.fromCharCode(0x202f);
const INSECABLE = String.fromCharCode(0xa0);
const APOS = String.fromCharCode(0x2019);

const sansAccents = (s) => s.normalize('NFD').replace(/\p{M}/gu, '');
const nu = (w) =>
  sansAccents(w)
    .toLowerCase()
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}']+$/gu, '');

/** Un mot qui en appelle un autre : ni une ligne ni un sous-titre ne finit par lui. */
const APPELLE = new Set(
  (
    'le la les un une des du de d au aux ce cet cette ces mon ma mes ton ta tes son sa ses notre nos votre vos leur leurs ' +
    'a en dans sur sous par pour avec sans vers chez entre contre selon depuis pendant des et ou mais donc or ni car que ' +
    'qui dont si comme quand lorsque puisque je tu il elle on nous vous ils elles ne se me te y tres plus moins trop assez ' +
    'aussi bien tout toute tous toutes chaque quelque quelques plusieurs aucun aucune deux trois quatre cinq est sont ai ' +
    'as ont avait suis es sommes etes etait c j l m n s t qu parce'
  ).split(' '),
);
/** Un mot devant lequel on respire. */
const OUVRE = new Set(
  'et ou mais donc or car que qui dont si comme quand lorsque puisque parce pour avec sans dans alors apres ensuite'.split(
    ' ',
  ),
);
const FIN_DE_PHRASE = /[.?!\u2026]["\u00bb)]*$/u;
const PAUSE_ECRITE = /[,;:]["\u00bb)]*$/u;
const UNITE =
  /^(?:%|euros?|dollars?|pips?|minutes?|secondes?|heures?|jours?|semaines?|mois|ans?|fois|h)\b|^%/iu;

/** Les espaces que la transcription a mis en trop (« l 'indice », « 50 % » coupe) : les mots restent. */
export function propre(texte) {
  let t = String(texte).normalize('NFC').replace(/\s+/gu, ' ').trim();
  for (const [de, vers] of MASQUES) t = t.split(de).join(vers);
  return t
    .replace(new RegExp(`(\\p{L}) (['${APOS}])(?=\\p{L})`, 'gu'), '$1$2')
    .replace(/ ([?!;])/gu, `${FINE}$1`)
    .replace(/ ([:%\u00bb])/gu, `${INSECABLE}$1`)
    .replace(/\u00ab /gu, `\u00ab${INSECABLE}`);
}

/**
 * Les mots d'une replique avec leurs temps. `minutes` : les mots du transcript brut et leurs temps (facultatif), dont
 * seuls les TEMPS servent (le texte brut n'est pas masque). Les mots egaux se repondent dans l'ordre (plus longue suite
 * commune) ; ceux qui n'ont pas de vis-a-vis se partagent le temps qui reste entre leurs voisins, a la longueur.
 */
export function minuter(cue, minutes = []) {
  const jetons = propre(cue.texte).split(' ').filter(Boolean);
  const bruts = [];
  // Le transcript brut coupe « l'analyse » en « l » et « 'analyse » : un jeton neuf commence a une espace.
  for (const m of minutes) {
    const w = String(m.w ?? '');
    const colle = bruts.length > 0 && (!/^\s/u.test(w) || /^\s*['\u2019%?!:;]/u.test(w));
    if (colle) {
      bruts.at(-1).w += w.trim();
      bruts.at(-1).finMs = m.finMs;
    } else bruts.push({ w: w.trim(), debutMs: m.debutMs, finMs: m.finMs });
  }
  const A = jetons.map(nu);
  const B = bruts.map((b) => nu(b.w));
  const T = Array.from({ length: A.length + 1 }, () => new Uint16Array(B.length + 1));
  for (let i = A.length - 1; i >= 0; i--)
    for (let j = B.length - 1; j >= 0; j--)
      T[i][j] = A[i] && A[i] === B[j] ? T[i + 1][j + 1] + 1 : Math.max(T[i + 1][j], T[i][j + 1]);
  const mots = jetons.map((w) => ({ w, debutMs: null, finMs: null }));
  for (let i = 0, j = 0; i < A.length && j < B.length; ) {
    if (A[i] && A[i] === B[j]) {
      mots[i].debutMs = Math.min(Math.max(bruts[j].debutMs, cue.debutMs), cue.finMs);
      mots[i].finMs = Math.min(Math.max(bruts[j].finMs, mots[i].debutMs), cue.finMs);
      i++;
      j++;
    } else if (T[i + 1][j] >= T[i][j + 1]) i++;
    else j++;
  }
  for (let i = 0; i < mots.length; ) {
    if (mots[i].debutMs !== null) {
      i++;
      continue;
    }
    let k = i;
    while (k < mots.length && mots[k].debutMs === null) k++;
    const debut = i === 0 ? cue.debutMs : mots[i - 1].finMs;
    const fin = Math.max(debut, k === mots.length ? cue.finMs : mots[k].debutMs);
    const total = mots.slice(i, k).reduce((s, m) => s + m.w.length + 1, 0);
    let t = debut;
    for (; i < k; i++) {
      mots[i].debutMs = Math.round(t);
      t += ((fin - debut) * (mots[i].w.length + 1)) / total;
      mots[i].finMs = Math.round(t);
    }
  }
  return mots;
}

/** Le prix d'une coupe entre deux mots : bas la ou la phrase respire, tres haut au milieu d'un groupe de mots. */
function prixCoupe(avant, apres) {
  if (!apres || FIN_DE_PHRASE.test(avant.w)) return 0;
  const pause = apres.debutMs - avant.finMs;
  const cle = nu(avant.w);
  const dernier = cle.split("'").at(-1);
  if (/^\p{N}/u.test(cle) && UNITE.test(nu(apres.w) || apres.w)) return 400;
  if (PAUSE_ECRITE.test(avant.w)) return 12;
  if (APPELLE.has(dernier)) return pause > 700 ? 60 : 220;
  if (/^\[/.test(avant.w) && !/\]/.test(avant.w)) return 400;
  const suite = nu(apres.w).split("'")[0];
  // « cette façon-là » écrit en deux mots, « unités de temps », « les 10 setups » : un seul groupe.
  if (suite === 'la' || suite === 'ci' || /^\p{N}+$/u.test(cle)) return pause > 700 ? 60 : 200;
  if (/^(?:de|du|des|d)$/.test(suite)) return pause > 700 ? 40 : 110;
  let prix = 60;
  if (OUVRE.has(suite)) prix = 26;
  if (pause > 250) prix -= 14;
  if (pause > 600) prix -= 10;
  return Math.max(prix, 4);
}

const long = (mots) => mots.reduce((n, m) => n + [...m.w].length + 1, -1);
const joindre = (mots) => mots.map((m) => m.w).join(' ');

/** Les mots d'un sous-titre en une ligne, ou deux au point qui coupe le moins mal ; null s'ils ne tiennent pas. */
function enLignes(mots) {
  const n = long(mots);
  if (n <= SIGNES_MAX) return { texte: joindre(mots), prix: 0 };
  if (n > SIGNES_MAX * LIGNES_MAX + 1) return null;
  let mieux = null;
  for (let k = 1; k < mots.length; k++) {
    const a = long(mots.slice(0, k));
    const b = long(mots.slice(k));
    if (a > SIGNES_MAX || b > SIGNES_MAX) continue;
    // Deux moities proches se lisent mieux ; a prix egal, la premiere ligne est la plus courte.
    const prix = prixCoupe(mots[k - 1], mots[k]) / 3 + Math.abs(a - b) / 6 + (a > b ? 1 : 0);
    if (!mieux || prix < mieux.prix)
      mieux = { texte: `${joindre(mots.slice(0, k))}\n${joindre(mots.slice(k))}`, prix };
  }
  return mieux;
}

/**
 * Les sous-titres d'une suite de mots minutes, par la coupe la moins chere (programmation dynamique) : chaque
 * sous-titre tient en deux lignes, dure entre les deux bornes, et ne finit pas au milieu d'un groupe de mots.
 */
export function couper(mots) {
  const n = mots.length;
  const mieux = new Array(n + 1).fill(null);
  mieux[0] = { prix: 0, de: -1, texte: '' };
  for (let i = 0; i < n; i++) {
    if (!mieux[i]) continue;
    for (let j = i + 1; j <= n; j++) {
      const bloc = mots.slice(i, j);
      const lignes = enLignes(bloc);
      if (!lignes) {
        // Un seul mot plus long que la ligne : pris seul, plutot qu'une suite sans issue.
        if (j > i + 1) break;
        continue;
      }
      const suite = mots[j]?.debutMs ?? Infinity;
      const parle = bloc.at(-1).finMs - bloc[0].debutMs;
      const tenu = Math.min(suite, bloc.at(-1).finMs + RESTE_MS) - bloc[0].debutMs;
      let prix = mieux[i].prix + prixCoupe(bloc.at(-1), mots[j]) + lignes.prix + 14;
      if (parle > DUREE_MAX_MS) prix += 500 + (parle - DUREE_MAX_MS) / 10;
      if (tenu < DUREE_MIN_MS) prix += 300;
      else if (tenu < 1600) prix += 25;
      // Une fin de phrase avalee au milieu d'un sous-titre : les deux phrases se liraient ensemble.
      for (let k = i; k < j - 1; k++) {
        if (FIN_DE_PHRASE.test(mots[k].w)) prix += 34;
        if (mots[k + 1].debutMs - mots[k].finMs > 1200) prix += 60;
      }
      if (!mieux[j] || prix < mieux[j].prix) mieux[j] = { prix, de: i, texte: lignes.texte };
    }
  }
  if (!mieux[n]) throw new Error('mot-plus-long-qu-une-ligne');
  const blocs = [];
  for (let j = n; j > 0; j = mieux[j].de)
    blocs.unshift({ mots: mots.slice(mieux[j].de, j), texte: mieux[j].texte });
  return blocs.map((b, k) => {
    const debutMs = b.mots[0].debutMs;
    const parle = b.mots.at(-1).finMs;
    const suite = blocs[k + 1]?.mots[0].debutMs ?? Infinity;
    let finMs = Math.max(parle, Math.min(parle + RESTE_MS, suite), debutMs + DUREE_MIN_MS);
    if (suite - finMs < TROU_MIN_MS) finMs = suite;
    return { debutMs, finMs: Math.min(finMs, suite, debutMs + DUREE_MAX_MS), texte: b.texte };
  });
}

/**
 * Les sous-titres d'une video : les mots des passages sortis du cours et ceux des membres s'en vont, puis chaque morceau
 * qui reste se coupe seul (jamais un sous-titre qui enjambe un passage retire). Un mot dont une partie tombe dans le
 * passage part avec lui, et un mot sans duree pose a son bord aussi. Une ligne dit chaque passage de membre.
 */
export function sousTitres(mots, sautes = [], membres = []) {
  const vides = [...sautes, ...membres];
  const dans = (m) =>
    vides.some((s) => (m.finMs > s.debutMs || m.debutMs === s.debutMs) && m.debutMs < s.finMs);
  const morceaux = [[]];
  for (const m of mots) {
    if (dans(m)) {
      if (morceaux.at(-1).length) morceaux.push([]);
    } else morceaux.at(-1).push(m);
  }
  // Le temps qui reste apres le dernier mot ne deborde jamais sur le passage retire.
  const lignes = morceaux
    .filter((x) => x.length)
    .flatMap(couper)
    .map((l) => {
      const s = vides.find((x) => l.debutMs < x.debutMs && l.finMs > x.debutMs);
      return s ? { ...l, finMs: s.debutMs } : l;
    });
  const dites = membres
    .filter((p) => DIT_MEMBRE[p.dit])
    .map(({ debutMs, finMs, dit }) => {
      // Le temps de ses paroles, et une seconde au moins tant que rien d'autre ne commence.
      const suite = [...lignes, ...vides].map((x) => x.debutMs).filter((d) => d >= finMs);
      const tenue = Math.min(debutMs + DUREE_MIN_MS, ...suite);
      return { debutMs, finMs: Math.max(finMs, tenue), texte: DIT_MEMBRE[dit], membre: true };
    });
  return [...lignes, ...dites].sort((a, b) => a.debutMs - b.debutMs);
}

/**
 * Ce qui sort du contrat dans des sous-titres deja ecrits, un motif par defaut (vide : conforme). Les bornes de temps
 * souffrent la seule exception que la parole impose : un mot dit seul, entre deux autres, plus vite qu'une seconde.
 */
export function defauts(doc, sautes = [], dureeMs = Infinity) {
  const out = [];
  const L = doc.lignes;
  if (L.length === 0) out.push('vide');
  let courts = 0;
  L.forEach((l, i) => {
    const lignes = l.texte.split('\n');
    if (lignes.length > LIGNES_MAX) out.push(`trop-de-lignes#${i}`);
    if (lignes.some((x) => [...x].length > SIGNES_MAX)) out.push(`ligne-trop-longue#${i}`);
    if (lignes.some((x) => x.trim() !== x || x === '')) out.push(`ligne-vide-ou-bordee#${i}`);
    // La ligne d'un membre dure ce que durent ses paroles.
    if (l.finMs <= l.debutMs || (!l.membre && l.finMs - l.debutMs > DUREE_MAX_MS))
      out.push(`duree-hors-bornes#${i}`);
    if (l.finMs - l.debutMs < DUREE_MIN_MS) courts++;
    if (i > 0 && l.debutMs < L[i - 1].finMs) out.push(`chevauchement#${i}`);
    if (l.debutMs >= dureeMs) out.push(`apres-la-fin#${i}`);
    if (sautes.some((s) => l.finMs > s.debutMs && l.debutMs < s.finMs))
      out.push(`passage-retire#${i}`);
  });
  if (courts > L.length / 50) out.push(`trop-courts:${courts}`);
  return out;
}

/** Un nom masque sous sa forme de travail, un courriel, un lien ou un numero : rien de cela ne part dans un sous-titre. */
const INTERDIT =
  /\[(?:membre|intervenant|lien retire|contact retire)\]|@|https?:|www\.|(?:\d[\s.-]?){10}/iu;

const memeSuite = (a, b, cle) => JSON.stringify(a.map(cle)) === JSON.stringify(b.map(cle));

/**
 * Pourquoi un document ne peut pas partir du cote des membres, ou null. Un replay n'est servi que si ses passages de
 * membres ont ete bornes (`passages`, relus une fois et ranges au depot du cours) : sans eux, rien ne dit qui parle, et
 * rien ne part. Dans un passage, une seule ligne, l'une des deux phrases de `DIT_MEMBRE`, marquee `membre` ; dans un
 * passage douteux, aucune. Ailleurs, aucune ligne ne se dit d'un membre.
 */
export function refusMembres(doc, replay, passages) {
  const phrases = Object.values(DIT_MEMBRE).filter(Boolean);
  if (!replay)
    return doc.membres ||
      doc.lignes.some((l) => l.membre || phrases.includes(l.texte.replace(/\n/g, ' ')))
      ? 'membre-hors-replay'
      : null;
  if (passages === null || !doc.membres) return 'membres-non-bornes';
  if (
    !Array.isArray(passages) ||
    passages.some(
      (p, i) =>
        !Object.hasOwn(DIT_MEMBRE, p.dit) ||
        !(p.debutMs >= (passages[i - 1]?.finMs ?? 0)) ||
        !(p.finMs > p.debutMs),
    )
  )
    return 'membres-mal-bornes';
  if (!memeSuite(doc.membres, passages, (p) => [p.debutMs, p.finMs, p.dit]))
    return 'membres-en-ecart';
  for (const p of passages) {
    const dites = doc.lignes.filter((l) => l.finMs > p.debutMs && l.debutMs < p.finMs);
    if (dites.some((l) => !l.membre || l.texte !== DIT_MEMBRE[p.dit])) return 'parole-de-membre';
    if (dites.length !== (DIT_MEMBRE[p.dit] ? 1 : 0)) return 'membre-sans-ligne';
  }
  return doc.lignes.some((l) => l.membre && !passages.some((p) => p.debutMs === l.debutMs))
    ? 'membre-hors-passage'
    : null;
}

/** Les passages de membres d'un replay dans le fichier du cours ; null, ce replay n'y est pas. */
export function passagesDeMembres(fichier, id) {
  const siens = (fichier?.videos ?? []).find((v) => v.videoId === id);
  return siens ? (siens.passages ?? undefined) : null;
}

/** Le premier motif pour lequel le chargeur refuse un document de sous-titres, ou null. */
export function refusSousTitres(doc, nom, video, horsCours, membres) {
  if (doc.videoId !== nom) return 'video-hors-nom';
  if (!video) return 'video-non-servie';
  const sautes = horsCours
    .filter((h) => h.videoId === nom)
    .map(({ debutMs, finMs }) => ({ debutMs, finMs }));
  if (
    JSON.stringify(doc.retires.map((r) => [r.debutMs, r.finMs])) !==
    JSON.stringify(sautes.map((s) => [s.debutMs, s.finMs]))
  )
    return 'passages-retires-en-ecart';
  if (doc.lignes.some((l) => INTERDIT.test(l.texte.replace(/\n/g, ' '))))
    return 'donnee-personnelle';
  const parle = refusMembres(doc, video.role === 'satellite', passagesDeMembres(membres, nom));
  if (parle) return parle;
  return defauts(doc, sautes, video.dureeSec * 1000)[0]?.replace(/#.*/, '') ?? null;
}
