'use client';

import Link from 'next/link';
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentProps,
  type ReactNode,
} from 'react';

import {
  garderBrouillon,
  lireBrouillon,
  sansAbonnement,
  useAideGardee,
  useCleBrouillon,
} from '@/components/pedagogie/brouillon-onglet';
import {
  PiedDEcran,
  SalleDeLArche,
  TeteDEcran,
  useSceneArche,
  useVivante,
  useVueArche,
} from '@/components/pedagogie/salle-de-l-arche';
import type { SceneArche, VueArche } from '@/components/pedagogie/scene/arche-en-scene';
import { COPY, typographier } from '@/lib/pedagogie/copy';

/**
 * The end of a module, one screen after the other on one arch. The page the server sends holds every section, as before:
 * read without a script, printed, or once he has closed the room, it is that page. Open, the room shows its sections one
 * at a time ; the fields, their drafts, their sends and their crisis help are the ones of the page.
 *
 * Never opened over a text of distress he had stored (`crise`), nor over the help the tab kept through a reload: his help
 * stands first, on a quiet page.
 */
export const ECRANS_DE_LA_FIN = [
  'controle',
  'gain',
  'avant',
  'lettre-rendue',
  'palier',
  'miroir',
  'si-alors',
  'lettre',
  'fait',
  'suivant',
] as const;
export type EcranFin = (typeof ECRANS_DE_LA_FIN)[number];
/** The next module, as its cover says it. */
export interface ModuleDApres {
  readonly nom: string;
  readonly promesse: string | null;
  readonly numero: number;
  /** Its page is open ; else it comes. */
  readonly publie: boolean;
  /** How many objectives it holds: as many empty places in its arch. */
  readonly places: number;
}

interface Deroule {
  readonly ouverte: boolean;
  readonly ecran: EcranFin | null;
  readonly suivant: () => void;
  /** The answer to a send of this screen says he is not well: the numbers are here, nothing is celebrated any more, and the
      next step is the quiet page. */
  readonly secours: (ecran: EcranFin) => void;
}
const LeDeroule = createContext<Deroule | null>(null);
/** The room around this screen ; null outside one (a page rendered alone). */
export const useDerouleDeLaFin = () => useContext(LeDeroule);

const DELAI_SANS_VIE_MS = 15_000;
/** Before the app comes alive the page waits behind one button ; if it never does, the page is given back whole. */
const ATTENTE = `(function(s){var a=s.parentNode;setTimeout(function(){a.hasAttribute('data-vivante')||a.removeAttribute('data-a-ouvrir')},${DELAI_SANS_VIE_MS})})(document.currentScript)`;

const prendreLeClavier = (e: HTMLElement) => {
  e.tabIndex = -1;
  e.focus({ preventScroll: true });
};

export function FinEnScene({
  module,
  numero,
  nom,
  ecrans,
  aFaire,
  crise,
  phrase,
  apres,
  suite,
  children,
}: {
  module: string;
  numero: number;
  nom: string;
  /** The screens this end has, in their order ; « fait » is always one of them. */
  ecrans: readonly EcranFin[];
  /** His sentence is still to write: he has not been to the end yet. */
  aFaire: boolean;
  crise: boolean;
  /** His sentence « si... alors », as stored. */
  phrase: string | null;
  apres: ModuleDApres | null;
  suite: string | null;
  children: ReactNode;
}) {
  const vivante = useVivante();
  // Where he is lives in the tab, like his drafts: the one reload a safety net makes brings him back to his screen.
  const cle = useCleBrouillon('fx-fin-ecran', module);
  const garde = useSyncExternalStore(
    sansAbonnement,
    () => lireBrouillon(cle),
    () => null,
  );
  const [dit, setDit] = useState<EcranFin | 'ferme' | null>(null);
  const [secours, setSecours] = useState(false);
  // His sentence comes back stored, and read as a crisis, with the answer to its own send: the room he is in stays, it holds
  // the numbers. Only what was there before him keeps it shut.
  const [criseAvantLui] = useState(crise);
  const aideGardee = useAideGardee();
  const aide = crise || criseAvantLui || secours || aideGardee;
  // A reload keeps his place ; a page he leaves does not: come back later, the end is read, never opened over him.
  useEffect(() => () => garderBrouillon(cle, ''), [cle]);
  const voulu = dit ?? garde;
  const ecran = ecrans.find((e) => e === voulu) ?? null;
  const ouverte = vivante && !criseAvantLui && !aideGardee && ecran !== null;
  const bouton = useRef<HTMLButtonElement>(null);
  const page = useRef<HTMLDivElement>(null);
  const dedans = useRef(false);
  useEffect(() => {
    dedans.current = ouverte;
  });
  const aller = (e: EcranFin) => {
    setDit(e);
    garderBrouillon(cle, e);
  };
  const fermer = () => {
    setDit('ferme');
    garderBrouillon(cle, '');
    // The page behind is there again: the keyboard goes back to the button that opens the room ; the numbers, once shown,
    // are lower on that page, and he is taken to them.
    requestAnimationFrame(() => {
      const numeros = (s: string) => page.current?.querySelector<HTMLElement>(s);
      const la = aide && (numeros('.fx-aide:not([data-rangee])') ?? numeros('.fx-aide'));
      if (!la) return bouton.current?.focus();
      la.scrollIntoView?.({ block: 'start', behavior: 'instant' });
      prendreLeClavier(la);
    });
  };
  // In the room, what he had under the keyboard left with his words: the numbers take it, and are read. The field draws them
  // once it has the answer, which may be after the room heard of it.
  useEffect(() => {
    const p = page.current;
    if (!ouverte || !secours || !p) return undefined;
    const prendre = () => {
      const la = p.querySelector<HTMLElement>('[data-la] .fx-aide');
      if (la) prendreLeClavier(la);
      return la !== null;
    };
    if (prendre()) return undefined;
    const veille = new MutationObserver(() => {
      if (prendre()) veille.disconnect();
    });
    veille.observe(p, { childList: true, subtree: true });
    return () => veille.disconnect();
  }, [ouverte, secours]);
  const secourir = (e: EcranFin) => {
    setSecours(true);
    // A reload would open the room again where he was, over the help: the tab forgets the screen, the room does not.
    garderBrouillon(cle, '');
    // Gone on while it was leaving: back to the screen that holds the numbers.
    if (dedans.current) setDit(e);
  };
  const rang = ecran ? ecrans.indexOf(ecran) : -1;
  const suivant = () => {
    const e = ecrans[rang + 1];
    if (aide || !e) fermer();
    else aller(e);
  };
  const premier = ecrans[0]!;
  // One full button on the page: while the end is still to live, the room is the only way on.
  const attend = aFaire && !aide && dit !== 'ferme';
  return (
    <div
      ref={page}
      className="fx-fin-suite"
      data-a-ouvrir={attend && !ouverte ? '' : undefined}
      data-vivante={vivante ? '' : undefined}
      suppressHydrationWarning
    >
      {vivante || !attend ? null : <script dangerouslySetInnerHTML={{ __html: ATTENTE }} />}
      {aide ? null : (
        <button
          ref={bouton}
          type="button"
          className={attend ? 'fx-btn fx-fin-ouvrir' : 'fx-btn fx-btn-calme fx-fin-ouvrir'}
          disabled={!vivante}
          onClick={() => aller(premier)}
        >
          {COPY[attend ? 'etape.continuer' : 'revoir.bouton']}
        </button>
      )}
      <LeDeroule value={{ ouverte, ecran, suivant, secours: secourir }}>
        <SalleDeLArche
          ouverte={ouverte}
          ecran={ecran ?? ''}
          nom={nom}
          fil={{ n: rang + 1, total: ecrans.length }}
          fermer={fermer}
        >
          {children}
          {ouverte ? (
            <>
              <EcranDeLaFin
                nom="fait"
                vue={{ quoi: 'fait' }}
                titre={COPY['attente.titre'].replace('{n}', String(numero))}
                principal={apres ? COPY['module.suivant.voir'] : undefined}
              >
                {phrase && !aide ? (
                  <div className="fx-fin-garde" data-entre="">
                    <p className="fx-scene-sur">{COPY['miroir.si-alors.titre']}</p>
                    <p>{typographier(phrase)}</p>
                  </div>
                ) : null}
              </EcranDeLaFin>
              {apres ? (
                <EcranDeLaFin
                  nom="suivant"
                  vue={{ quoi: 'suivant', places: apres.places }}
                  sur={COPY['module.suivant.titre']}
                  titre={apres.nom}
                  sansPied
                >
                  <div className="fx-fin-dits" data-entre="">
                    {apres.promesse ? <p className="fx-scene-dit">{apres.promesse}</p> : null}
                    {apres.publie ? null : (
                      <p className="fx-scene-source">
                        {COPY['miroir.module-arrive'].replace('{n}', String(apres.numero))}
                      </p>
                    )}
                  </div>
                  <div className="fx-scene-actions fx-fin-pied" data-entre="">
                    <Link className="fx-scene-principal" href={suite ?? '/formation'}>
                      {COPY[apres.publie ? 'miroir.suite' : 'miroir.retour-formation']}
                    </Link>
                  </div>
                </EcranDeLaFin>
              ) : null}
            </>
          ) : null}
        </SalleDeLArche>
      </LeDeroule>
    </div>
  );
}

/**
 * One section of the page, which is one screen of the room. Outside the room it is the element it always was, with what
 * it always held ; in the room it has its title, its image and its button.
 */
export function EcranDeLaFin({
  nom,
  vue = null,
  noms,
  sur,
  titre,
  principal,
  dit,
  sansPied = false,
  liste,
  premiere = 0,
  children,
  ...reste
}: {
  nom: EcranFin;
  /** What the arch shows ; null when the screen leads it itself. */
  vue?: VueArche | null;
  /** The name of each stone, for who listens. */
  noms?: readonly string[] | undefined;
  sur?: string | undefined;
  titre?: string | undefined;
  /** The word of its button ; « Continuer » by default. */
  principal?: string | undefined;
  /** One line under the title: how to read the image. */
  dit?: string | undefined;
  /** The screen has its own way on. */
  sansPied?: boolean;
  /** The lines one stone each names, by their selector: only the one he touches is read. */
  liste?: string | undefined;
  premiere?: number;
} & Omit<ComponentProps<'div'>, 'title'>) {
  const d = useDerouleDeLaFin();
  const scene = useSceneArche();
  const la = d?.ouverte === true && d.ecran === nom;
  const racine = useRef<HTMLDivElement>(null);
  useVueArche(la ? scene : null, vue, noms);
  useLaPierreTouchee(la ? scene : null, racine, liste, premiere);
  if (!d) return <div {...reste}>{children}</div>;
  return (
    <div ref={racine} data-ecran={nom} data-la={la ? '' : undefined} {...reste}>
      {la && titre ? <TeteDEcran sur={sur} titre={titre} /> : null}
      {la && dit ? (
        <p className="fx-scene-dit" data-entre="">
          {dit}
        </p>
      ) : null}
      {children}
      {la && !sansPied ? (
        <div className="fx-scene-actions fx-fin-pied" data-entre="">
          <button type="button" className="fx-scene-principal" onClick={d.suivant}>
            {principal ?? COPY['etape.continuer']}
          </button>
        </div>
      ) : null}
    </div>
  );
}

/** What he already kept, on a visit after: the page shows it bare, the room gives it its title, its image and a way on. */
export function DejaGarde({
  ecran,
  vue,
  titre,
  children,
}: {
  ecran: EcranFin;
  vue: VueArche;
  titre?: string;
  children: ReactNode;
}) {
  const d = useDerouleDeLaFin();
  const scene = useSceneArche();
  const la = d?.ouverte === true && d.ecran === ecran;
  useVueArche(la ? scene : null, vue);
  if (!la || !d) return children;
  return (
    <>
      {titre ? (
        <h2 className="fx-scene-sur" data-titre="" data-entre="">
          {titre}
        </h2>
      ) : null}
      {children}
      <PiedDEcran principal={{ mot: COPY['etape.continuer'], va: d.suivant }} />
    </>
  );
}

/** One line of the list for one stone: the one he touches comes up, the others stay there for who listens. */
function useLaPierreTouchee(
  scene: SceneArche | null,
  racine: React.RefObject<HTMLElement | null>,
  liste: string | undefined,
  premiere: number,
): void {
  useEffect(() => {
    const r = racine.current;
    if (!scene || !liste || !r) return undefined;
    const lignes = [...r.querySelectorAll<HTMLElement>(liste)];
    const montre = (rang: number) => {
      lignes.forEach((l, i) => l.toggleAttribute('data-choisie', i === rang));
      scene.choisis(rang);
      scene.mesure();
    };
    montre(premiere);
    scene.horloge.attends(1900, () => scene.choisis(premiere), 'premiere');
    scene.ecouter({
      pierre: (rang) => {
        scene.horloge.oublie('premiere');
        montre(rang);
        const l = lignes[rang];
        const jouer = (x: number) => {
          if (l) l.style.opacity = x < 1 ? String(x) : '';
        };
        scene.horloge.vit(360, jouer, { cle: 'ligne' });
      },
    });
    return () => {
      scene.horloge.oublie('premiere');
      scene.ecouter(null);
      for (const l of lignes) l.removeAttribute('data-choisie');
    };
  }, [scene, racine, liste, premiere]);
}

/**
 * « Avant la vidéo », « Au test »: the time is under his finger, and the stones move with it. It plays once by itself, so
 * who touches nothing still sees his after ; the hand that takes it stops it.
 */
export function LeTempsDeLaFin() {
  const scene = useSceneArche();
  const d = useDerouleDeLaFin();
  const la = d?.ouverte === true && d.ecran === 'avant';
  const champ = useRef<HTMLInputElement>(null);
  const bloc = useRef<HTMLDivElement>(null);
  const lis = (t: number) => {
    scene?.temps(t);
    const [c, b] = [champ.current, bloc.current];
    if (!c || !b) return;
    c.value = String(Math.round(t * 100));
    c.style.setProperty('--v', String(t * 100));
    b.parentElement?.style.setProperty('--fx-temps', t.toFixed(3));
    b.toggleAttribute('data-apres', t > 0.5);
  };
  const jouer = (vers: number, ms: number, retard: number) => {
    if (!scene) return;
    const de = Number(champ.current?.value ?? 0) / 100;
    scene.horloge.vit(ms, (x) => lis(de + (vers - de) * x), { retard, cle: 'temps' });
  };
  const main = useRef({ lis, jouer });
  useEffect(() => {
    main.current = { lis, jouer };
  });
  useEffect(() => {
    if (!la || !scene) return undefined;
    main.current.lis(0);
    main.current.jouer(1, 2600, 2100);
    return () => scene.horloge.oublie('temps');
  }, [la, scene]);
  if (!la) return null;
  return (
    <div ref={bloc} className="fx-fin-temps" data-entre="">
      <input
        ref={champ}
        className="fx-scene-glisse"
        type="range"
        min={0}
        max={100}
        defaultValue={0}
        aria-label={COPY['fin.temps']}
        onInput={(e) => {
          scene?.horloge.oublie('temps');
          lis(Number(e.currentTarget.value) / 100);
        }}
      />
      <div>
        <button type="button" onClick={() => jouer(0, 900, 0)}>
          {COPY['avant-apres.avant']}
        </button>
        <button type="button" onClick={() => jouer(1, 900, 0)}>
          {COPY['avant-apres.apres']}
        </button>
      </div>
    </div>
  );
}

/** What became of a send: his words kept, others kept before them (another tab), or the numbers. */
export type IssueDeLaSalle = 'gardee' | 'deja' | 'aide';
/** What the room does with a field of the page. */
interface ChampEnScene {
  /** Its screens, in the room only. */
  readonly avant: ReactNode;
  readonly apres: ReactNode;
  /** Another draft was written: the field starts again from it. */
  readonly version: number;
  /** A send left, or came back: meanwhile nothing can put other words under the ones that leave. */
  readonly enVol: (vole: boolean) => void;
  readonly gardee: (issue: IssueDeLaSalle) => void;
}

/** A line of his this tab keeps at every key, read again after a reload like any draft. */
function useLigneGardee(cle: string | null): readonly [string, (t: string) => void] {
  const garde = useSyncExternalStore(
    sansAbonnement,
    () => lireBrouillon(cle) ?? '',
    () => '',
  );
  const [dite, setDite] = useState<string | null>(null);
  const dire = (t: string) => {
    setDite(t);
    garderBrouillon(cle, t);
  };
  return [dite ?? garde, dire];
}

type EtapePhrase = 'si' | 'alors' | 'phrase' | 'tient' | 'deja' | 'aide';
const MOMENTS = [1, 2, 3, 4] as const;
/** What he types on the way to his sentence, each under its own key beside the draft of the field. */
const MOITIES = ['vu', 'alors', 'moment'] as const;
const SUITES = [1, 2, 3] as const;
/** His own words, without the ones the sentence already says, nor its full stop. */
export const propre = (t: string): string =>
  t
    .trim()
    .replace(/^(?:(?:si\s+)?je\s+vois|alors)\s+/iu, '')
    .replace(/[\s.]+$/u, '');
/** Every second half offered ; any other one is his own, and nothing of ours takes its place. */
const SUITES_DITES = MOMENTS.flatMap((m) => SUITES.map((k) => propre(COPY[`fin.suite.${m}.${k}`])));
export const phraseEntiere = (vu: string, alors: string): string =>
  COPY['fin.phrase'].replace('{vu}', () => propre(vu)).replace('{alors}', () => propre(alors));

/**
 * His sentence in two halves: what he sees, then what he does. It only writes the draft of the field below, the one the
 * page always had ; there he reads it whole, changes a word if he likes, and sends it himself. Nothing else leaves: his two
 * halves and the moment he chose live in this tab like the draft, and go with his sentence.
 */
export function useSiAlorsEnScene(
  cleDuChamp: string | null,
): ChampEnScene & { readonly etape: EtapePhrase | null } {
  const d = useDerouleDeLaFin();
  const scene = useSceneArche();
  const la = d?.ouverte === true && d.ecran === 'si-alors';
  const [etape, setEtape] = useState<EtapePhrase | null>(null);
  const cleDe = (quoi: (typeof MOITIES)[number]) => cleDuChamp && `${cleDuChamp}:${quoi}`;
  const [vu, setVu] = useLigneGardee(cleDe('vu'));
  const [alors, setAlors] = useLigneGardee(cleDe('alors'));
  const [choisi, setMoment] = useLigneGardee(cleDe('moment'));
  const moment = MOMENTS.find((m) => String(m) === choisi) ?? null;
  const [aSaMain, setLibre] = useState<boolean | null>(null);
  const libre = aSaMain ?? (vu !== '' && !MOMENTS.some((m) => COPY[`fin.vu.${m}`] === vu));
  const [vole, enVol] = useState(false);
  const [version, setVersion] = useState(0);
  // A draft of this tab: his sentence is already there, he reads it before he changes it.
  const deja = useSyncExternalStore(
    sansAbonnement,
    () => lireBrouillon(cleDuChamp) !== null,
    () => false,
  );
  const deLui = alors.trim() !== '' && !SUITES_DITES.includes(propre(alors));
  const prete = { si: propre(vu).length > 2, alors: propre(alors).length > 2 };
  const ici: EtapePhrase =
    etape ?? (deja || !cleDuChamp ? 'phrase' : prete.si && alors !== '' ? 'alors' : 'si');
  useVueArche(
    la ? scene : null,
    ici === 'si' || ici === 'alors'
      ? { quoi: ici, pose: prete[ici] }
      : { quoi: ici === 'deja' ? 'tient' : ici },
  );
  const bloc = useRef<HTMLDivElement>(null);
  // Its title is read first at each step, like the one of any screen.
  const premiere = useRef(true);
  useEffect(() => {
    if (!la) return;
    if (!premiere.current)
      bloc.current?.querySelector<HTMLElement>('[data-titre]')?.focus({ preventScroll: true });
    premiere.current = false;
    scene?.mesure();
  }, [la, ici, libre, scene]);
  const composer = () => {
    garderBrouillon(cleDuChamp, phraseEntiere(vu, alors));
    setVersion((v) => v + 1);
    setEtape('phrase');
  };
  const gardee = (issue: IssueDeLaSalle) => {
    setEtape(issue === 'gardee' ? 'tient' : issue);
    for (const m of MOITIES) garderBrouillon(cleDe(m), '');
    if (issue === 'aide') d?.secours('si-alors');
  };
  if (!la || !d)
    return { avant: null, apres: null, version, etape: la ? ici : null, enVol, gardee };

  const passer = { mot: COPY['avant-test.passer'], va: d.suivant };
  const changerVu = (t: string) => {
    // What we offered went with another first half ; what he wrote stays.
    if (propre(t) !== propre(vu) && !deLui) setAlors('');
    setVu(t);
  };
  const suites = moment ? SUITES.map((k) => COPY[`fin.suite.${moment}.${k}`]) : [];
  const avant = (
    <div ref={bloc} className="fx-fin-moitie" data-etape={ici} key={ici}>
      {ici === 'si' ? (
        <>
          <TeteDEcran sur={COPY['miroir.si-alors.titre']} titre={COPY['fin.si']} />
          <div className="fx-fin-cote">
            {libre ? (
              <>
                <div className="fx-fin-pastilles">
                  {MOMENTS.map((m) => (
                    <button
                      key={m}
                      type="button"
                      aria-pressed={moment === m}
                      onClick={() => setMoment(String(m))}
                    >
                      {COPY[`fin.moment.${m}`]}
                    </button>
                  ))}
                </div>
                <label className="fx-fin-ecrire">
                  <span>{COPY['fin.je-vois']}</span>
                  <textarea
                    className="fx-fin-phrase"
                    rows={2}
                    value={vu}
                    onChange={(e) => {
                      setLibre(true);
                      changerVu(e.target.value);
                    }}
                  />
                </label>
              </>
            ) : (
              <div className="fx-scene-choix fx-fin-moments">
                {MOMENTS.map((m) => {
                  const t = COPY[`fin.vu.${m}`];
                  return (
                    <button
                      key={m}
                      type="button"
                      aria-pressed={moment === m && vu === t}
                      onClick={() => {
                        setMoment(String(m));
                        changerVu(t);
                      }}
                    >
                      <span>
                        <small>{COPY[`fin.moment.${m}`]}</small>
                        {t}
                      </span>
                    </button>
                  );
                })}
                <button type="button" onClick={() => setLibre(true)}>
                  {COPY['fin.mes-mots']}
                </button>
              </div>
            )}
            <PiedDEcran
              principal={{
                mot: COPY['etape.continuer'],
                va: () => setEtape('alors'),
                ferme: !prete.si,
              }}
              second={libre ? { mot: COPY['fin.revenir'], va: () => setLibre(false) } : passer}
            />
          </div>
        </>
      ) : ici === 'alors' ? (
        <>
          <TeteDEcran
            sur={COPY['fin.si-vu'].replace('{vu}', () => propre(vu))}
            titre={COPY['fin.alors']}
          />
          <div className="fx-fin-cote">
            {suites.length > 0 && !deLui ? (
              <div className="fx-fin-pastilles">
                {suites.map((t) => (
                  <button
                    key={t}
                    type="button"
                    aria-pressed={propre(alors) === propre(t)}
                    onClick={() => setAlors(t)}
                  >
                    {t}
                  </button>
                ))}
              </div>
            ) : null}
            <label className="fx-fin-ecrire">
              <span className="fx-scene-hors">{COPY['fin.alors']}</span>
              <textarea
                className="fx-fin-phrase"
                rows={2}
                value={alors}
                placeholder={COPY['fin.je']}
                onChange={(e) => {
                  // Back here by a reload: emptied, the field stays under his hands.
                  setEtape('alors');
                  setAlors(e.target.value);
                }}
              />
            </label>
            <PiedDEcran
              principal={{ mot: COPY['etape.continuer'], va: composer, ferme: !prete.alors }}
              second={{ mot: COPY['fin.revenir'], va: () => setEtape('si') }}
            />
          </div>
        </>
      ) : ici === 'aide' ? null : (
        <>
          <h2 className="fx-scene-sur" data-titre="" data-entre="">
            {COPY['miroir.si-alors.titre']}
          </h2>
          {ici === 'deja' ? null : (
            <p className="fx-scene-dit fx-fin-consigne" data-entre="">
              {COPY[ici === 'phrase' ? 'fin.pousse-moitie' : 'fin.ensemble']}
            </p>
          )}
        </>
      )}
    </div>
  );
  const apres =
    ici === 'phrase' ? (
      <PiedDEcran
        second={{
          mot: COPY['fin.changer'],
          va: () => setEtape(prete.si ? 'alors' : 'si'),
          ferme: vole,
        }}
      />
    ) : ici === 'tient' || ici === 'deja' || ici === 'aide' ? (
      <PiedDEcran principal={{ mot: COPY['etape.continuer'], va: d.suivant }} />
    ) : null;
  return { avant, apres, version, etape: ici, enVol, gardee };
}

const DEBUTS = [1, 2, 3, 4] as const;
/**
 * His letter in the room: four sentences begun for him, his field, and the light that leaves with it. A beginning takes the
 * place of what the field holds: offered over an empty field or another beginning, never over a word of his.
 */
export function useLettreEnScene(cleDuChamp: string | null): ChampEnScene & {
  readonly issue: IssueDeLaSalle | null;
  readonly surSaisie: (texte: string) => void;
} {
  const d = useDerouleDeLaFin();
  const scene = useSceneArche();
  const la = d?.ouverte === true && d.ecran === 'lettre';
  const [version, setVersion] = useState(0);
  const [texte, surSaisie] = useLigneGardee(cleDuChamp);
  const [vole, enVol] = useState(false);
  const [issue, setIssue] = useState<IssueDeLaSalle | null>(null);
  const ecrite = texte.trim() !== '';
  const deLui = ecrite && !DEBUTS.some((k) => COPY[`fin.lettre.${k}.phrase`] === texte.trim());
  useVueArche(
    la ? scene : null,
    issue === 'aide' ? { quoi: 'aide' } : issue ? { quoi: 'envoyee' } : { quoi: 'lettre', ecrite },
  );
  const gardee = (i: IssueDeLaSalle) => {
    setIssue(i);
    if (i === 'aide') d?.secours('lettre');
  };
  const champ = { version, issue, surSaisie, enVol, gardee };
  if (!la || !d) return { avant: null, apres: null, ...champ };
  return {
    ...champ,
    avant:
      issue || vole || deLui ? null : (
        <div className="fx-fin-pastilles" data-entre="">
          {DEBUTS.map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => {
                surSaisie(COPY[`fin.lettre.${k}.phrase`]);
                setVersion((v) => v + 1);
              }}
            >
              {COPY[`fin.lettre.${k}`]}
            </button>
          ))}
        </div>
      ),
    apres: (
      <>
        {issue === 'gardee' ? (
          <p className="fx-scene-dit" data-entre="">
            {COPY['miroir.lettre.gardee']}
          </p>
        ) : null}
        <PiedDEcran
          principal={issue ? { mot: COPY['etape.continuer'], va: d.suivant } : null}
          second={issue ? null : { mot: COPY['avant-test.passer'], va: d.suivant }}
        />
      </>
    ),
  };
}
