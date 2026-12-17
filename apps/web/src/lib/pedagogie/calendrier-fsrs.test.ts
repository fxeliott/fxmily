import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createEmptyCard } from 'ts-fsrs';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { parEchelle, revientLe, type NoteReponse, type ReponseNotee } from './calendrier';
import { MOTEUR_FSRS, parFsrs, regrouper, REGLAGES_FSRS } from './calendrier-fsrs';
import { rappelDepuis, rappelDu, type Tentative } from './etats';
import { calendrierDesRevisions } from './revisions';
import { CALENDRIER_ADAPTATIF, INTERVALLE_MAX_JOURS, MS_PAR_JOUR } from './seuils';

const rapporter = vi.hoisted(() => vi.fn());
vi.mock('./rapport-erreur', () => ({ rapporterErreur: rapporter }));
vi.mock('ts-fsrs', async (importOriginal) => {
  const m = await importOriginal<typeof import('ts-fsrs')>();
  return { ...m, fsrs: vi.fn(m.fsrs), createEmptyCard: vi.fn(m.createEmptyCard) };
});
afterEach(() => {
  rapporter.mockClear();
});

/** Fictive answers on a fixed clock, in days. The reference dates were read once on ts-fsrs 5.4.2 with these settings. */
const J0 = Date.UTC(2026, 0, 10);
const jour = (j: number) => new Date(J0 + j * MS_PAR_JOUR);
const rep = (j: number, note: NoteReponse = 'sur'): ReponseNotee => ({ note, le: jour(j) });
/** Days from his first answer, day 0, to the date the notion comes back. */
const revient = (reponses: readonly ReponseNotee[]) =>
  (parFsrs(reponses, jour(0)).getTime() - J0) / MS_PAR_JOUR;
const t = (j: number, o: Partial<Tentative> = {}): Tentative => ({
  itemId: `q${j}`,
  reussie: true,
  binaire: false,
  contexteNeuf: false,
  le: jour(j),
  ordre: 0,
  ...o,
});

const ICI = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.resolve(ICI, '../..');

describe('parFsrs : le calendrier adaptatif des revisions', () => {
  it('une premiere reponse revient au moins un jour apres elle, sure plus tard qu hesitante, hesitante plus tard que ratee', () => {
    const [rate, hesite, sur] = (['rate', 'hesite', 'sur'] as const).map((n) =>
      revient([rep(0, n)]),
    );
    expect(rate).toBeGreaterThanOrEqual(1);
    expect(hesite).toBeGreaterThan(rate!);
    expect(sur).toBeGreaterThan(hesite!);
    expect([rate, hesite, sur]).toEqual([1, 2, 3]);
  });

  it('juste en devinant revient comme une reponse ratee, plus tot qu une reponse sure', () => {
    const devine = revientLe([t(0, { certitude: 'devine' })], jour(0), parFsrs);
    expect(devine).toEqual(revientLe([t(0, { reussie: false })], jour(0), parFsrs));
    expect(devine.getTime()).toBeLessThan(
      revientLe([t(0, { certitude: 'certain' })], jour(0), parFsrs).getTime(),
    );
  });

  it('trois rates de suite : une date valide, un jour apres le dernier, sans erreur rapportee', () => {
    const d = parFsrs([rep(0, 'rate'), rep(1, 'rate'), rep(2, 'rate')], jour(0));
    expect(Number.isFinite(d.getTime())).toBe(true);
    expect(d).toEqual(jour(3));
    expect(rapporter).not.toHaveBeenCalled();
  });

  it('sans aucune reponse comptee : l echelle depuis son debut, sans erreur rapportee', () => {
    expect(parFsrs([], jour(0))).toEqual(parEchelle([], jour(0)));
    expect(parFsrs([], jour(0))).toEqual(jour(2));
    expect(revientLe([t(1, { binaire: true })], jour(0), parFsrs)).toEqual(jour(2));
    expect(rapporter).not.toHaveBeenCalled();
  });

  it('l ordre recu ne compte pas, ni le rang a la meme seconde, et une horloge reculee rend une date valide', () => {
    const lignes = [t(0), t(3, { certitude: 'plutot' }), t(10)];
    const d = revientLe(lignes, jour(0), parFsrs);
    expect(revientLe([...lignes].reverse(), jour(0), parFsrs)).toEqual(d);
    expect(parFsrs([rep(10), rep(0), rep(3, 'hesite')], jour(0))).toEqual(d);
    const meme = [t(0, { ordre: 1 }), t(0, { reussie: false, ordre: 0 })];
    expect(revientLe(meme, jour(0), parFsrs)).toEqual(
      revientLe([...meme].reverse(), jour(0), parFsrs),
    );
    expect(Number.isFinite(parFsrs([rep(5), rep(4, 'rate')], jour(0)).getTime())).toBe(true);
    expect(rapporter).not.toHaveBeenCalled();
  });

  it('le meme historique donne la meme date sous trois fuseaux, autour d un changement d heure', () => {
    const avant = process.env.TZ;
    const reponses: readonly ReponseNotee[] = [
      { note: 'sur', le: new Date(Date.UTC(2026, 2, 28, 22, 30)) },
      { note: 'rate', le: new Date(Date.UTC(2026, 2, 29, 0, 30)) },
      { note: 'hesite', le: new Date(Date.UTC(2026, 3, 2, 9)) },
    ];
    const sous = (tz: string) => {
      process.env.TZ = tz;
      return {
        date: parFsrs(reponses, reponses[0]!.le).getTime(),
        decalage: new Date(Date.UTC(2026, 2, 29, 12)).getTimezoneOffset(),
      };
    };
    try {
      const [utc, paris, auckland] = ['UTC', 'Europe/Paris', 'Pacific/Auckland'].map(sous);
      // The zone was really applied: three different offsets on that day.
      expect(new Set([utc!.decalage, paris!.decalage, auckland!.decalage]).size).toBe(3);
      expect(paris!.date).toBe(utc!.date);
      expect(auckland!.date).toBe(utc!.date);
    } finally {
      if (avant === undefined) delete process.env.TZ;
      else process.env.TZ = avant;
    }
  });

  it('l interrupteur choisit le calendrier des revisions : adaptatif ou echelle', () => {
    expect(calendrierDesRevisions(true)).toBe(parFsrs);
    expect(calendrierDesRevisions(false)).toBe(parEchelle);
    expect(typeof CALENDRIER_ADAPTATIF).toBe('boolean');
  });

  it('trois reponses d un test a la meme seconde comptent comme une seule, de la note la plus basse', () => {
    expect(parFsrs([rep(0), rep(0, 'hesite'), rep(0)], jour(0))).toEqual(
      parFsrs([rep(0, 'hesite')], jour(0)),
    );
    const presque = J0 + MS_PAR_JOUR - 1;
    expect(regrouper([rep(0), { note: 'rate', le: new Date(presque) }, rep(1)])).toEqual([
      { note: 'rate', le: presque },
      { note: 'sur', le: jour(1).getTime() },
    ]);
  });

  it('une ligne sans certitude : juste, elle compte sure ; fausse, ratee', () => {
    const sansCertitude = revientLe([t(0)], jour(0), parFsrs);
    expect(sansCertitude).toEqual(revientLe([t(0, { certitude: 'certain' })], jour(0), parFsrs));
    expect(sansCertitude).toEqual(jour(3));
    expect(revientLe([t(0, { reussie: false })], jour(0), parFsrs)).toEqual(
      parFsrs([rep(0, 'rate')], jour(0)),
    );
  });

  it('une question a deux choix ne change aucune date, ratee ou juste', () => {
    const base = revientLe([t(0)], jour(0), parFsrs);
    expect(revientLe([t(0), t(1, { binaire: true, reussie: false })], jour(0), parFsrs)).toEqual(
      base,
    );
    expect(revientLe([t(0), t(1, { binaire: true })], jour(0), parFsrs)).toEqual(base);
  });

  it('des reglages figes, la meme date a chaque appel, et la bibliotheque en 5.4.2 exacte', () => {
    expect(REGLAGES_FSRS).toMatchObject({
      request_retention: 0.9,
      maximum_interval: 120,
      enable_fuzz: false,
      enable_short_term: false,
    });
    expect(Object.isFrozen(REGLAGES_FSRS)).toBe(true);
    const h = [rep(0), rep(3, 'hesite'), rep(9), rep(30)];
    expect(parFsrs(h, jour(0))).toEqual(parFsrs(h, jour(0)));
    let dir = ICI;
    while (!existsSync(path.join(dir, 'node_modules/ts-fsrs/package.json'))) {
      expect(path.dirname(dir)).not.toBe(dir);
      dir = path.dirname(dir);
    }
    const lu = (f: string) => JSON.parse(readFileSync(f, 'utf8'));
    expect(lu(path.join(dir, 'node_modules/ts-fsrs/package.json')).version).toBe('5.4.2');
    // Never a range: a 6.x needs another Node than the server's.
    const declare = lu(path.join(SRC, '../package.json')).dependencies?.['ts-fsrs'];
    expect(declare).toBe('5.4.2');
  });

  it('toujours sur, repondu le jour dit : les jours 3, 17, 74 et 195, puis jamais plus de 121 jours d ecart', () => {
    const reponses: ReponseNotee[] = [rep(0)];
    while (reponses.length < 9) reponses.push({ note: 'sur', le: parFsrs(reponses, jour(0)) });
    const jours = reponses.map((r) => (r.le.getTime() - J0) / MS_PAR_JOUR);
    // Exact dates: a spread (fuzz) would move them, even the same way at each call.
    expect(jours.slice(1, 5)).toEqual([3, 17, 74, 195]);
    // ts-fsrs keeps Good one day past Hard, which the ceiling bounds: the longest gap is the ceiling plus one day.
    const ecarts = jours.slice(1).map((j, i) => j - jours[i]!);
    expect(Math.max(...ecarts)).toBe(INTERVALLE_MAX_JOURS + 1);
  });

  it('une bibliotheque qui leve, ou qui rend une date invalide ou pas apres sa reponse : l echelle, et l erreur rapportee', () => {
    const h = [rep(0), rep(3)];
    const echelle = parEchelle(h, jour(0));
    vi.mocked(createEmptyCard).mockImplementationOnce(() => {
      throw new Error('panne');
    });
    expect(parFsrs(h, jour(0))).toEqual(echelle);
    expect(rapporter).toHaveBeenCalledWith('formation.revisions.calendrier', expect.any(Error));
    // The one engine of the module, made to return a due date it should never give.
    const rend = (due: Date) => {
      const espion = vi
        .spyOn(MOTEUR_FSRS, 'next')
        .mockReturnValue({ card: { due } } as unknown as ReturnType<typeof MOTEUR_FSRS.next>);
      try {
        return parFsrs(h, jour(0));
      } finally {
        espion.mockRestore();
      }
    };
    expect(rend(new Date(Number.NaN))).toEqual(echelle);
    expect(rend(jour(3))).toEqual(echelle);
    const invalide = [rep(0), { note: 'sur' as const, le: new Date(Number.NaN) }];
    expect(parFsrs(invalide, jour(0))).toEqual(parEchelle([rep(0)], jour(0)));
    expect(rapporter).toHaveBeenCalledTimes(4);
  });

  it('un membre toujours juste revient de 3 a 15 fois par an, la premiere annee comme la deuxieme, sur ou hesitant', () => {
    for (const note of ['sur', 'hesite'] as const) {
      const reponses: ReponseNotee[] = [{ note, le: jour(0) }];
      while (reponses.at(-1)!.le.getTime() < jour(731).getTime())
        reponses.push({ note, le: parFsrs(reponses, jour(0)) });
      const dans = (a: number, b: number) =>
        reponses.filter((r) => r.le >= jour(a) && r.le < jour(b)).length;
      for (const [a, b] of [
        [1, 366],
        [366, 731],
      ] as const) {
        expect(dans(a, b), `${note} ${a}`).toBeGreaterThanOrEqual(3);
        expect(dans(a, b), `${note} ${a}`).toBeLessThanOrEqual(15);
      }
    }
  });

  it('le rappel de l accompagnement garde l echelle : deux jours apres l acquisition, la ou le calendrier adaptatif dit trois', () => {
    const acquise = [
      t(0, { itemId: 'a' }),
      t(0, { itemId: 'b', ordre: 1 }),
      t(0, { itemId: 'c', ordre: 2, contexteNeuf: true }),
    ];
    expect(rappelDu(acquise, jour(2))).toBe(true);
    expect(rappelDepuis(acquise, jour(0), jour(2), parFsrs)).toBe(false);
    expect(rappelDepuis(acquise, jour(0), jour(3), parFsrs)).toBe(true);
  });

  it('aucune lecture d horloge dans le calendrier adaptatif, et aucun fichier client ne l atteint', () => {
    expect(readFileSync(path.join(ICI, 'calendrier-fsrs.ts'), 'utf8')).not.toMatch(
      /Date\.now|performance\.now|new Date\(\s*\)/,
    );
    const sources: string[] = [];
    const parcourir = (d: string) => {
      for (const e of readdirSync(d, { withFileTypes: true })) {
        const p = path.join(d, e.name);
        if (e.isDirectory()) {
          if (e.name !== 'node_modules' && !e.name.startsWith('.')) parcourir(p);
        } else if (/\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name)) sources.push(p);
      }
    };
    parcourir(SRC);
    const IMPORT =
      /(?:^|;)\s*(?:import|export)\s+(?!type\b)(?:[^'";]*?\sfrom\s+)?['"]([^'"]+)['"]/gm;
    const resoudre = (de: string, s: string) => {
      const base = s.startsWith('@/')
        ? path.join(SRC, s.slice(2))
        : path.resolve(path.dirname(de), s);
      return ['', '.ts', '.tsx', '/index.ts', '/index.tsx']
        .map((x) => base + x)
        .find((f) => sources.includes(f));
    };
    const atteints = new Set<string>();
    const paquets = new Set<string>();
    /** Who first brought each file in: the chain to show when a client file reaches the library. */
    const parent = new Map<string, string>();
    const chaine = (f: string): string[] =>
      parent.has(f) ? [...chaine(parent.get(f)!), path.relative(SRC, f)] : [path.relative(SRC, f)];
    const file = sources.filter((f) => /^\s*['"]use client['"]/.test(readFileSync(f, 'utf8')));
    expect(file.length).toBeGreaterThan(0);
    while (file.length > 0) {
      const f = file.pop()!;
      if (atteints.has(f)) continue;
      atteints.add(f);
      const texte = readFileSync(f, 'utf8');
      // A server action file: the client only receives references to its functions, never its code.
      if (/^\s*['"]use server['"]/.test(texte)) continue;
      for (const [, s] of texte.matchAll(IMPORT)) {
        if (!s!.startsWith('.') && !s!.startsWith('@/')) paquets.add(s!);
        else {
          const r = resoudre(f, s!);
          if (r && !parent.has(r) && !atteints.has(r)) parent.set(r, f);
          if (r) file.push(r);
        }
      }
    }
    // Witness: the scan does go through the states, which a client file imports by value.
    expect(atteints.has(path.join(ICI, 'etats.ts'))).toBe(true);
    expect([...atteints].filter((f) => f.endsWith('calendrier-fsrs.ts')).map(chaine)).toEqual([]);
    expect(paquets.has('ts-fsrs')).toBe(false);
  });
});
