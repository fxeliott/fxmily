import { ADRESSE_GESTE } from '@/lib/pedagogie/vue-parcours';

/**
 * What a card in scenes keeps when he moves on : his taps, under the names the card gives them. The card calls it and
 * goes on at once ; it never waits for the network and never blocks him.
 *
 * Each moment has one place in the queue of this browser (`localStorage`: the tab may close before the send), taken out
 * once the server has answered. Changed before it left, an answer replaces the one waiting: the one he gave up is never
 * sent. Sent twice, by two tabs or after an answer lost on its way, it carries the same key and the journal keeps one
 * row. The queue is his: it is named like his drafts (`BrouillonsDuMembre`), only his own page empties it, and the
 * server refuses a send whose name is not the one of the session.
 */
export type ValeurGardee = string | number | boolean | readonly (string | number)[];

export type Garde = {
  readonly carte: string;
  readonly moment: string;
  readonly valeurs: Readonly<Record<string, ValeurGardee>>;
  /** Asked again by the server: sent even when this page has already said it. */
  readonly encore?: boolean;
};

/**
 * Where a card crossed by the hand stands, in one word its last moment reads (`useSyncExternalStore`): its answers are on their
 * way, wait in this browser, or have arrived ; then what the server said, which alone says the card done.
 */
export type SuiteDeCarte = '' | 'envoi' | 'attente' | 'faite' | 'refus' | `manque:${string}`;

const FILE = 'fx-geste';
const REPRISE_MS = 2000;
const REPRISE_MAX_MS = 5 * 60_000;
/** Older than this, an answer that never left is let go. */
const GARDEE_MS = 30 * 24 * 60 * 60_000;
/** The key of an answer, never a text: a sentence leaves by the field of the card, read for distress and erasable. */
const RE_CLE = /^[a-z0-9-]{1,40}$/;

let nom: string | null = null;
let attente = REPRISE_MS;
let relance: ReturnType<typeof setTimeout> | undefined;
/** By place: what this page kept last, what is on its way, and the queue itself when the browser keeps nothing. */
const derniers = new Map<string, string>();
const enVol = new Set<string>();
const memoire = new Map<string, string>();
/** By card: the last word of the server ; and whether the last try got there. */
const dites = new Map<string, SuiteDeCarte>();
const lecteurs = new Set<() => void>();
let coupe = false;
const prevenir = () => lecteurs.forEach((f) => f());
export function suivreLesCartes(f: () => void): () => void {
  lecteurs.add(f);
  return () => void lecteurs.delete(f);
}
export function ouEnEst(carte: string): SuiteDeCarte {
  const dite = dites.get(carte) ?? '';
  if (dite === 'faite' || nom === null) return dite;
  const attend = places().some((c) => carteDe(c) === carte);
  return attend ? (coupe ? 'attente' : 'envoi') : dite;
}
/** The card of a place in the queue: what stands between the name and the moment. */
const carteDe = (cle: string): string => cle.slice(`${FILE}:${nom}:`.length, cle.lastIndexOf('.'));

function lire(cle: string): string | null {
  try {
    return memoire.get(cle) ?? window.localStorage.getItem(cle);
  } catch {
    return memoire.get(cle) ?? null;
  }
}
function poser(cle: string, texte: string): void {
  try {
    window.localStorage.setItem(cle, texte);
    memoire.delete(cle);
  } catch {
    memoire.set(cle, texte);
  }
}
/** Only what was sent: an answer changed meanwhile, here or in another tab, keeps its place. */
function retirer(cle: string, texte: string): void {
  if (memoire.get(cle) === texte) memoire.delete(cle);
  try {
    if (window.localStorage.getItem(cle) === texte) window.localStorage.removeItem(cle);
  } catch {
    // Nothing was kept there.
  }
}
function places(): string[] {
  const cles = new Set(memoire.keys());
  try {
    for (let i = 0; i < window.localStorage.length; i++) cles.add(window.localStorage.key(i) ?? '');
  } catch {
    // The queue of this page only.
  }
  return [...cles].filter((c) => c.startsWith(`${FILE}:${nom}:`));
}

const perime = (texte: string): boolean => {
  try {
    const { evenement } = JSON.parse(texte) as { evenement: { occurredAt: string } };
    return !(Date.now() - Date.parse(evenement.occurredAt) < GARDEE_MS);
  } catch {
    return true;
  }
};
/** True once the server has said its last word, kept or refused ; false: it did not get there, or he must sign in again. */
async function parti(body: string, carte: string): Promise<boolean> {
  const dire = (x: SuiteDeCarte) => {
    if (dites.get(carte) !== 'faite') dites.set(carte, x);
  };
  if (perime(body)) return true;
  try {
    const r = await fetch(ADRESSE_GESTE, {
      method: 'POST',
      keepalive: true,
      headers: { 'Content-Type': 'application/json' },
      body,
    });
    if (!r.ok) {
      const refuse = r.status === 400 || r.status === 413;
      if (refuse) dire('refus');
      return refuse;
    }
    const dit = (await r.json()) as {
      ok?: boolean;
      error?: string;
      carte?: { faite: boolean; manque: readonly string[] };
    };
    if (dit.ok !== true) {
      if (dit.error !== 'unknown') dire('refus');
      return dit.error !== 'unknown';
    }
    if (dit.carte) dire(dit.carte.faite ? 'faite' : `manque:${dit.carte.manque.join(',')}`);
    return true;
  } catch {
    return false;
  }
}

/** One send at a time for one place, so that his last answer is also the last one written. */
async function envoyer(cle: string): Promise<void> {
  if (enVol.has(cle)) return;
  enVol.add(cle);
  try {
    for (let texte = lire(cle); texte !== null; texte = lire(cle)) {
      const la = await parti(texte, carteDe(cle));
      coupe = !la;
      if (!la) {
        relance ??= setTimeout(() => {
          relance = undefined;
          vider();
        }, attente);
        attente = Math.min(attente * 2, REPRISE_MAX_MS);
        return;
      }
      attente = REPRISE_MS;
      retirer(cle, texte);
    }
  } finally {
    enVol.delete(cle);
    prevenir();
  }
}
function vider(): void {
  if (nom !== null) for (const cle of places()) void envoyer(cle);
}

/** Called by each page of a member (`BrouillonsDuMembre`): what waited in this browser leaves, his and only his. */
export function reprendreGestes(deQui: string): void {
  nom = deQui;
  window.addEventListener('online', vider);
  vider();
}

export function garderMoment({ carte, moment, valeurs, encore = false }: Garde): void {
  if (nom === null) return;
  const cle = (v: string | number) => typeof v === 'number' || RE_CLE.test(v);
  const gardees = Object.fromEntries(
    Object.entries(valeurs).flatMap(([k, v]) => {
      const x = typeof v === 'boolean' ? Number(v) : v;
      return (typeof x === 'object' ? x.every(cle) : cle(x)) ? [[k, x]] : [];
    }),
  );
  if (Object.keys(gardees).length === 0) return;
  const place = `${FILE}:${nom}:${carte}.${moment}`;
  const dit = JSON.stringify(gardees);
  // Passed again without a change: said once.
  if (derniers.get(place) === dit && !encore) return;
  derniers.set(place, dit);
  const evenement = {
    kind: 'exercice_joue',
    eventKey: crypto.randomUUID(),
    occurredAt: new Date().toISOString(),
    unitKey: carte.includes('.carte.') ? carte : carte.replace('.', '.carte.'),
    payload: { exercice: 'scene', moment, valeurs: gardees, version: 1 },
  };
  poser(place, JSON.stringify({ nom, evenement }));
  void envoyer(place);
  prevenir();
}
