'use client';

import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import {
  type FormEvent,
  type ReactNode,
  type RefObject,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';

import {
  APRES_MAX,
  CHAMP_APRES,
  ISSUES,
  RUBRIQUES_AVANT,
  RUBRIQUE_MAX,
  type Avant,
  type ChampRefuse,
  type Issue,
} from '@/lib/pedagogie/compte-rendu';
import { AideDeCrise, AideDuTexteRange } from '@/components/pedagogie/aide-de-crise';
import {
  aideDuBrouillon,
  garderAideDuBrouillon,
  garderBrouillon,
  lireBrouillon,
  sansAbonnement,
  useCleBrouillon,
  useGarderAide,
} from '@/components/pedagogie/brouillon-onglet';
import { EnvoiGarde } from '@/components/pedagogie/envoi-garde';
import { LumiereVivante } from '@/components/pedagogie/lumiere-vivante';
import { pagePerimee, RechargerLaPage } from '@/components/pedagogie/page-perimee';
import type { ResultatCompteRendu } from '@/lib/pedagogie/compte-rendu-serveur';
import { COPY } from '@/lib/pedagogie/copy';
import type { NiveauAlerte } from '@/lib/pedagogie/detection';
import type { ModuleId } from '@/lib/pedagogie/parcours';
import { getCrisisResources, type CrisisResource } from '@/lib/safety/crisis-detection';

/**
 * The screen of the replay report. Its button waits for the hydration, as every form of the formation: sent
 * before it, a refusal came back as an empty page, without its message nor the help numbers the privacy page promises at
 * once. A send is made here so that nothing is lost: one send at a time (a second click is ignored), the text stays in
 * its fields whatever happens (the network down, a refusal), and each field keeps its draft in this tab until it is
 * sent. The sealed « avant » is read from the server, so it shows on any device ; a draft never sent stays in the tab
 * that wrote it.
 */

type Deposer = (fd: FormData) => Promise<ResultatCompteRendu>;
type Message = keyof typeof COPY;

const MESSAGE_ERREUR: Record<Exclude<ResultatCompteRendu, { ok: true }>['error'], Message> = {
  invalid_input: 'compte-rendu.erreur.vide',
  unknown_item: 'compte-rendu.erreur.ferme',
  step_closed: 'compte-rendu.erreur.ferme',
  needs_before: 'compte-rendu.erreur.sans-avant',
  already_answered: 'compte-rendu.erreur.deja',
  rate_limited: 'compte-rendu.erreur.limite',
  unknown: 'compte-rendu.erreur.panne',
};
const MESSAGE_CHAMP: Record<ChampRefuse['raison'], Message> = {
  vide: 'compte-rendu.erreur.vide',
  'trop-long': 'compte-rendu.erreur.trop-long',
  invalide: 'compte-rendu.erreur.invalide',
};

/** One send at a time, its outcome, and the drafts of the form's fields. */
function useEnvoi(
  module: ModuleId,
  champs: readonly string[],
  deposer: Deposer,
  form: RefObject<HTMLFormElement | null>,
) {
  const [envoi, setEnvoi] = useState(false);
  const [refus, setRefus] = useState<{ message: Message | null; champs: readonly ChampRefuse[] }>({
    message: null,
    champs: [],
  });
  const [aide, setAide] = useState<readonly CrisisResource[]>([]);
  const [perime, setPerime] = useState(false);
  const enVol = useRef(false);
  // The drafts of this module, his own ; one key per field.
  const cles = useCleBrouillon('fx-compte-rendu', module);
  const garderAide = useGarderAide();
  // A draft of this form is one whose send already showed the help: it comes back with his words, and stays once a
  // send has removed them.
  const revenue = useSyncExternalStore(
    sansAbonnement,
    () => champs.some((nom) => aideDuBrouillon(cles && `${cles}:${nom}`)),
    () => false,
  );
  const [tenue, setTenue] = useState(false);
  // After hydration, each empty field takes back its draft (the server renders none).
  useEffect(() => {
    for (const nom of champs) {
      const el = form.current?.elements.namedItem(nom);
      if (el instanceof HTMLTextAreaElement && el.value === '')
        el.value = lireBrouillon(cles && `${cles}:${nom}`) ?? '';
    }
  }, [cles, champs, form]);
  const surSaisie = (e: FormEvent<HTMLFormElement>) => {
    const el = e.target as HTMLTextAreaElement;
    if (el.tagName === 'TEXTAREA' && el.name)
      garderBrouillon(cles && `${cles}:${el.name}`, el.value);
  };
  const surEnvoi = async (e: FormEvent<HTMLFormElement>) => {
    // Handled here once hydrated: React then never runs the form's own action, nothing is sent twice.
    e.preventDefault();
    if (enVol.current || perime) return;
    enVol.current = true;
    setEnvoi(true);
    if (revenue) setTenue(true);
    try {
      const r = await deposer(new FormData(e.currentTarget));
      // Shown once, the help stays until he leaves the page: no later send takes it away.
      if (r.crisisLevel) {
        setAide(getCrisisResources(r.crisisLevel));
        garderAide();
      }
      if (r.ok) {
        for (const nom of champs) garderBrouillon(cles && `${cles}:${nom}`, '');
        setRefus({ message: null, champs: [] });
      } else {
        if (r.crisisLevel)
          for (const nom of champs) garderAideDuBrouillon(cles && `${cles}:${nom}`);
        setRefus({
          message: r.champs?.length ? null : MESSAGE_ERREUR[r.error],
          champs: r.champs ?? [],
        });
      }
    } catch (err) {
      const perimee = pagePerimee(err);
      setPerime(perimee);
      setRefus({
        message: perimee ? 'carte.erreur.invalide' : 'compte-rendu.erreur.reseau',
        champs: [],
      });
    } finally {
      enVol.current = false;
      setEnvoi(false);
    }
  };
  return { envoi, refus, perime, aide, aideRevenue: tenue || revenue, surSaisie, surEnvoi };
}

/**
 * The thread of the report: the light of style A, its bead on the moment he is in. It moves on when the « avant » is
 * sealed, then when the « apres » is deposited: the three moments are the whole exercise, said in three words.
 */
const MOMENTS = ['avant', 'apres', 'depose'] as const;
function Fil({ moment }: { moment: (typeof MOMENTS)[number] }) {
  const rang = MOMENTS.indexOf(moment);
  return (
    <div className="fx-cr-fil">
      <LumiereVivante
        key={moment}
        className="fx-cr-lumiere"
        reglages={{
          horizon: 0.36,
          chute: 0.46,
          lignes: 72,
          halo: 0,
          perle: (rang + 0.5) / MOMENTS.length,
        }}
      />
      <ol className="fx-cr-temps">
        {MOMENTS.map((m) => (
          <li key={m} aria-current={m === moment ? 'step' : undefined}>
            {COPY[`compte-rendu.moment.${m}`]}
          </li>
        ))}
      </ol>
    </div>
  );
}

/** One question of a form: its label, its hint and, refused, its error, all read with the field. */
function Champ({
  base,
  nom,
  rang,
  libelle,
  aide,
  max,
  refus,
}: {
  base: string;
  nom: string;
  /** « 2 sur 6 », over the question of a form that has several. */
  rang?: string | undefined;
  libelle: string;
  aide: string;
  max: number;
  refus: ChampRefuse | undefined;
}) {
  const id = `${base}-${nom}`;
  return (
    <div className="fx-cr-champ">
      {rang ? <p className="fx-cr-rang">{rang}</p> : null}
      <label htmlFor={id} className="fx-cr-libelle">
        {libelle}
      </label>
      <p id={`${id}-aide`} className="fx-cr-aide">
        {aide}
      </p>
      <textarea
        id={id}
        name={nom}
        className="fx-question-zone"
        required
        maxLength={max}
        rows={2}
        aria-invalid={refus ? 'true' : undefined}
        aria-describedby={refus ? `${id}-aide ${id}-erreur` : `${id}-aide`}
      />
      {refus ? (
        <p id={`${id}-erreur`} className="fx-cr-erreur">
          {COPY[MESSAGE_CHAMP[refus.raison]]}
        </p>
      ) : null}
    </div>
  );
}

function Pied({
  envoi,
  perime,
  bouton,
  message,
  base,
}: {
  envoi: boolean;
  /** The page is out of date (page-perimee.ts): a new try would fail the same way. */
  perime: boolean;
  bouton: Message;
  message: Message | null;
  base: string;
}) {
  return (
    <div className="fx-cr-pied">
      {perime ? (
        <RechargerLaPage />
      ) : (
        <EnvoiGarde
          className="fx-btn"
          aria-disabled={envoi ? 'true' : undefined}
          aria-describedby={`${base}-etat`}
        >
          {COPY[bouton]}
        </EnvoiGarde>
      )}
      <p id={`${base}-etat`} className="fx-question-etat" aria-live="polite">
        {envoi
          ? COPY['compte-rendu.envoi']
          : message && !perime
            ? null
            : COPY['compte-rendu.brouillon']}
      </p>
      {message ? (
        <p className="fx-cr-erreur" role="alert">
          {COPY[message]}
        </p>
      ) : null}
    </div>
  );
}

function AvantScelle({ avant }: { avant: Avant }) {
  return (
    <section className="fx-cr-scelle" aria-labelledby="cr-scelle-titre">
      <h2 id="cr-scelle-titre" className="fx-cr-titre">
        {COPY['compte-rendu.avant.scelle']}
      </h2>
      <dl className="fx-cr-lu">
        {RUBRIQUES_AVANT.map((id) => (
          <div key={id}>
            <dt>{COPY[`compte-rendu.avant.${id}`]}</dt>
            <dd>{avant[id]}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

const CHAMPS_APRES = [CHAMP_APRES] as const;

export function CompteRendu({
  module,
  avant,
  apres,
  issue,
  niveau,
  adresseFin,
  deposerAvant,
  deposerApres,
}: {
  module: ModuleId;
  avant: Avant | null;
  apres: string | null;
  issue: Issue | null;
  /** The crisis level the server read on the texts it hands back (`lireCompteRendu`). */
  niveau: NiveauAlerte | null;
  adresseFin: string;
  deposerAvant: Deposer;
  deposerApres: Deposer;
}) {
  const base = useId();
  // Refs held here, never inside what the hook returns: the render reads its state only.
  const formAvant = useRef<HTMLFormElement>(null);
  const formApres = useRef<HTMLFormElement>(null);
  const premier = useEnvoi(module, RUBRIQUES_AVANT, deposerAvant, formAvant);
  const second = useEnvoi(module, CHAMPS_APRES, deposerApres, formApres);
  // The help stands above the three states, never inside a form: a send that succeeds replaces its form by the next
  // state, and the help went with it at the instant it was needed. It takes the focus when it comes, so it is on screen
  // and heard wherever he was in the form. On a later visit the texts stored come back word for word: the server read
  // their level, and the help comes back with them, over the page, without taking the focus.
  const aide = second.aide.length > 0 ? second.aide : premier.aide;
  const aideVue = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (aide.length > 0) aideVue.current?.focus();
  }, [aide]);
  const avecAide = (etat: ReactNode) => (
    <>
      {aide.length > 0 ? (
        <AideDeCrise ref={aideVue} ressources={aide} />
      ) : premier.aideRevenue || second.aideRevenue ? (
        <AideDeCrise ressources={getCrisisResources('high')} />
      ) : (
        <AideDuTexteRange niveau={niveau} />
      )}
      {etat}
    </>
  );
  if (!avant) {
    const refusDe = (id: string) => premier.refus.champs.find((c) => c.champ === id);
    return avecAide(
      <>
        <Fil moment="avant" />
        <form
          ref={formAvant}
          className="fx-cr-formulaire"
          data-fx-garde=""
          action={deposerAvant as unknown as (fd: FormData) => void}
          onChange={premier.surSaisie}
          // The server action itself, so the form is a POST before React: never a text in the address.
          onSubmit={premier.surEnvoi}
          aria-labelledby={`${base}-titre`}
        >
          <input type="hidden" name="module" value={module} />
          <h2 id={`${base}-titre`} className="fx-cr-titre">
            {COPY['compte-rendu.avant.titre']}
          </h2>
          <p className="fx-cr-consigne">{COPY['compte-rendu.avant.consigne']}</p>
          <p className="fx-cr-aide">{COPY['compte-rendu.avant.sans-replay']}</p>
          {RUBRIQUES_AVANT.map((id, i) => (
            <Champ
              key={id}
              base={base}
              nom={id}
              rang={COPY['compte-rendu.rang']
                .replace('{n}', String(i + 1))
                .replace('{total}', String(RUBRIQUES_AVANT.length))}
              libelle={COPY[`compte-rendu.avant.${id}`]}
              aide={COPY[`compte-rendu.aide.${id}`]}
              max={RUBRIQUE_MAX}
              refus={refusDe(id)}
            />
          ))}
          <p className="fx-cr-note">{COPY['compte-rendu.avant.note']}</p>
          <Pied
            envoi={premier.envoi}
            perime={premier.perime}
            bouton="compte-rendu.avant.sceller"
            message={premier.refus.message}
            base={`${base}-avant`}
          />
        </form>
      </>,
    );
  }
  if (apres !== null) {
    return avecAide(
      <>
        <Fil moment="depose" />
        <AvantScelle avant={avant} />
        <section className="fx-cr-scelle" aria-labelledby={`${base}-apres`}>
          <h2 id={`${base}-apres`} className="fx-cr-titre">
            {COPY['compte-rendu.apres.depose']}
          </h2>
          <dl className="fx-cr-lu">
            <div>
              <dt>{COPY['compte-rendu.apres.lecon']}</dt>
              <dd>{apres}</dd>
            </div>
            {issue ? (
              <div>
                <dt>{COPY['compte-rendu.issue.titre']}</dt>
                <dd>{COPY[`compte-rendu.issue.${issue}`]}</dd>
              </div>
            ) : null}
          </dl>
        </section>
        <p className="fx-cr-consigne">{COPY['compte-rendu.depose.texte']}</p>
        <Link className="fx-btn fx-cr-suite" href={adresseFin}>
          {COPY['compte-rendu.suite']}
          <ArrowRight aria-hidden="true" strokeWidth={1.75} />
        </Link>
      </>,
    );
  }
  const refusIssue = second.refus.champs.find((c) => c.champ === 'issue');
  return avecAide(
    <>
      <Fil moment="apres" />
      <AvantScelle avant={avant} />
      <form
        ref={formApres}
        className="fx-cr-formulaire"
        data-fx-garde=""
        action={deposerApres as unknown as (fd: FormData) => void}
        onChange={second.surSaisie}
        // The server action itself, so the form is a POST before React: never a text in the address.
        onSubmit={second.surEnvoi}
        aria-labelledby={`${base}-titre-apres`}
      >
        <input type="hidden" name="module" value={module} />
        <h2 id={`${base}-titre-apres`} className="fx-cr-titre">
          {COPY['compte-rendu.apres.titre']}
        </h2>
        <p className="fx-cr-consigne">{COPY['compte-rendu.apres.consigne']}</p>
        <Champ
          base={base}
          nom={CHAMP_APRES}
          libelle={COPY['compte-rendu.apres.lecon']}
          aide={COPY['compte-rendu.apres.aide']}
          max={APRES_MAX}
          refus={second.refus.champs.find((c) => c.champ === CHAMP_APRES)}
        />
        <fieldset
          className="fx-cr-issue"
          aria-describedby={
            refusIssue ? `${base}-issue-aide ${base}-issue-erreur` : `${base}-issue-aide`
          }
        >
          <legend className="fx-cr-libelle">{COPY['compte-rendu.issue.titre']}</legend>
          <p id={`${base}-issue-aide`} className="fx-cr-aide">
            {COPY['compte-rendu.issue.aide']}
          </p>
          <div className="fx-porte-options">
            {[...ISSUES, '' as const].map((v) => (
              <label key={v || 'aucune'} className="fx-porte-option">
                <input type="radio" name="issue" value={v} defaultChecked={v === ''} />
                <span>
                  {
                    COPY[
                      v === '' ? 'compte-rendu.issue.aucune' : (`compte-rendu.issue.${v}` as const)
                    ]
                  }
                </span>
              </label>
            ))}
          </div>
          {refusIssue ? (
            <p id={`${base}-issue-erreur`} className="fx-cr-erreur">
              {COPY['compte-rendu.erreur.invalide']}
            </p>
          ) : null}
        </fieldset>
        <Pied
          envoi={second.envoi}
          perime={second.perime}
          bouton="compte-rendu.apres.deposer"
          message={second.refus.message}
          base={`${base}-apres-pied`}
        />
      </form>
    </>,
  );
}
