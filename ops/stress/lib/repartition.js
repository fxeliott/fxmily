// Pure helpers of S5, without any k6 import, so node tests them (repartition.test.mjs) and k6 imports them.

/** mulberry32: a small seeded generator ; the same seed gives the same draw on every run (the « hasard fixe »). */
export function generateur(graine) {
  let a = graine >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * The choice of each VU on « Avant de commencer »: exactly floor(n/2) refuse, the others accept, shuffled by a fixed
 * seed (Fisher-Yates), so accepting and refusing members mix along the ramp instead of the first half all accepting.
 */
export function repartition(n, graine) {
  if (!Number.isInteger(n) || n < 0) throw new RangeError(`repartition: n invalide (${n})`);
  const refus = Math.floor(n / 2);
  const t = Array.from({ length: n }, (_, i) => (i < refus ? 'refuser' : 'accepter'));
  const r = generateur(graine);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [t[i], t[j]] = [t[j], t[i]];
  }
  return t;
}

/** The choice of VU `vu` (1-based, as k6's __VU) ; a VU beyond the table wraps. */
export function choixDuVu(tableau, vu) {
  if (!tableau.length) throw new RangeError('choixDuVu: tableau vide');
  return tableau[(vu - 1) % tableau.length];
}

/** A version 4 UUID drawn from `r` (a `generateur`): the trace keys stay reproducible for one seed and one VU. */
export function uuid(r) {
  const o = Array.from({ length: 16 }, () => Math.floor(r() * 256));
  o[6] = (o[6] & 0x0f) | 0x40;
  o[8] = (o[8] & 0x3f) | 0x80;
  const x = o.map((b) => b.toString(16).padStart(2, '0')).join('');
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20)}`;
}

/** `/formation/<module>/<carte>` and its unit key, as `cleCarte` builds it (evenements.ts) ; anything else is null. */
export function carteDuChemin(chemin) {
  const m = /^\/formation\/([a-z0-9-]+)\/([a-z0-9-]+)$/.exec(chemin);
  return m ? { module: m[1], carte: m[2], cle: `${m[1]}.carte.${m[2]}` } : null;
}

/**
 * The body of a form sent without script (multipart/form-data), as a browser sends the hidden fields of a server
 * form. A name with a quote or a line break is refused: it would break the part's header.
 */
export function corpsMultipart(champs, frontiere) {
  const parts = champs.map(([nom, valeur]) => {
    if (/["\r\n]/.test(nom))
      throw new Error(`corpsMultipart: nom de champ refuse (${JSON.stringify(nom)})`);
    return `--${frontiere}\r\nContent-Disposition: form-data; name="${nom}"\r\n\r\n${valeur}\r\n`;
  });
  return `${parts.join('')}--${frontiere}--\r\n`;
}

/** The sends every member replays, captured in this order in the rehearsal's browser (README § S5). */
export const ETAPES_REQUISES = ['texte_libre', 'video', 'production'];

/**
 * The captured sends (file `S5_ETAPES`): a JSON array of `{ nom, page, action, corps, etatRouteur?, attendu? }`.
 * `attendu` is the text the answer must hold (default `"ok":true`, the success of the formation's actions).
 * Refused, with every problem named: a step missing, a malformed one, a name twice, or a `production` that is not on
 * the card of S5_CARTE (the card read, traced and crossed must be one card).
 */
export function lireEtapes(texte, carte) {
  let brut;
  try {
    // A file written by PowerShell 5.1 (`-Encoding utf8`) starts with a byte order mark, which JSON.parse refuses.
    brut = JSON.parse(texte.charCodeAt(0) === 0xfeff ? texte.slice(1) : texte);
  } catch (e) {
    throw new Error(`S5_ETAPES: JSON illisible (${e.message})`);
  }
  if (!Array.isArray(brut)) throw new Error('S5_ETAPES: un tableau est attendu');
  const manque = [];
  const vus = new Set();
  const etapes = brut.map((e, i) => {
    const ou = `etape ${i + 1}`;
    if (!e || typeof e !== 'object') {
      manque.push(`${ou}: objet attendu`);
      return null;
    }
    if (typeof e.nom !== 'string' || !/^[a-z][a-z0-9_]*$/.test(e.nom))
      manque.push(`${ou}: nom (minuscules, chiffres et _)`);
    else if (vus.has(e.nom)) manque.push(`${ou}: nom en double (${e.nom})`);
    else vus.add(e.nom);
    if (typeof e.page !== 'string' || !/^\/formation(\/[a-z0-9-]+)*$/.test(e.page))
      manque.push(`${ou}: page (/formation...)`);
    if (typeof e.action !== 'string' || !/^[0-9a-f]{40,}$/i.test(e.action))
      manque.push(`${ou}: action (en-tete Next-Action)`);
    if (typeof e.corps !== 'string' || !e.corps.length) manque.push(`${ou}: corps`);
    if (e.etatRouteur !== undefined && typeof e.etatRouteur !== 'string')
      manque.push(`${ou}: etatRouteur (texte)`);
    if (e.attendu !== undefined && (typeof e.attendu !== 'string' || !e.attendu.length))
      manque.push(`${ou}: attendu (texte)`);
    return { ...e, attendu: e.attendu || '"ok":true' };
  });
  for (const nom of ETAPES_REQUISES) if (!vus.has(nom)) manque.push(`etape ${nom} absente`);
  // The before-test (avant-test-actions.ts) is asked while the video step is open: replayed after `video`, each of its
  // sends would answer `step_closed`. Optional (« Passer »), one send per question: avant_test_1, avant_test_2...
  const iVideo = etapes.findIndex((e) => e && e.nom === 'video');
  etapes.forEach((e, i) => {
    if (
      iVideo >= 0 &&
      i > iVideo &&
      e &&
      typeof e.nom === 'string' &&
      e.nom.startsWith('avant_test')
    )
      manque.push(`etape ${e.nom} apres video (l avant-test se refuse une fois la video vue)`);
  });
  const production = etapes.find((e) => e && e.nom === 'production');
  if (production && production.page !== carte)
    manque.push(`production sur ${production.page}, S5_CARTE vaut ${carte}`);
  if (manque.length) throw new Error(`S5_ETAPES: ${manque.join(' ; ')}`);
  return etapes;
}
