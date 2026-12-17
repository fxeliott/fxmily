'use client';

import { Check, ChevronRight, MessageSquare, Phone } from 'lucide-react';
import {
  type FormEvent,
  type ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';

import { EnvoiGarde } from '@/components/pedagogie/envoi-garde';
import { COPY } from '@/lib/pedagogie/copy';
import type { DerouleEcrit } from '@/lib/pedagogie/deroule';
import { mesurerEcrit, type MesureEcrit } from '@/lib/pedagogie/deroule-mesure';
import {
  CRISIS_RESOURCES_FR,
  getCrisisResources,
  type CrisisResource,
} from '@/lib/safety/crisis-detection';
import { TRADINGVIEW_URL_MAX } from '@/lib/schemas/tradingview-url';

import { focusPerdu } from '../titre-qui-prend-le-focus';
import { Enligne, type Revoir } from './bloc-texte';
import { ReponseNonEnregistree, type IssueEnvoi } from './envoi';

/**
 * The answer field starts at three lines and grows with what is written. CSS does it where
 * `field-sizing: content` exists (formation.css) ; elsewhere the field takes the height of its text on each keystroke,
 * never under its three-line floor (the CSS min-height) nor over its ceiling (max-height, then it scrolls).
 */
// A `CSS` object without `supports` (a server render, an old engine, the test setup) is read as no support.
const TAILLE_CSS =
  typeof CSS !== 'undefined' &&
  typeof CSS.supports === 'function' &&
  CSS.supports('field-sizing', 'content');
function grandir(zone: HTMLTextAreaElement): void {
  if (TAILLE_CSS) return;
  zone.style.height = 'auto';
  zone.style.height = `${zone.scrollHeight + 2}px`;
}

/**
 * The free question of a card.
 *
 * The instruction above, a writing surface, "Sans montant" as a discreet reminder when the instruction asks for it
 * (the sentence leaves the instruction and becomes the reminder, said once). The draft is kept in the tab at every
 * keystroke (`sessionStorage`): it leaves with the tab, so a text, a crisis text too, does not stay on a
 * shared device ; it survives a reload of the page. "J'ai répondu" crosses the card (never "Valide"). States, in `data-etat`: vide, en-cours, envoi, envoyee,
 * erreur, aide. "aide": the action returned a crisis level (`getCrisisResources` gives numbers for it), the answer
 * is kept and the screen shows the listening lines of `lib/safety`, numbers only, no promise of an answer, never red.
 * A question that asks for a past trade offers the beginner's way, written once in copy.ts.
 */

export type EtatQuestion = 'vide' | 'en-cours' | 'envoi' | 'envoyee' | 'erreur' | 'aide';
/**
 * Sends the answer, and the link of his chart when the question asks one and he filled it ; resolves with the crisis
 * level the server measured (and `deja` when an earlier answer was stored instead), rejects when nothing was stored.
 * `deroule`: how he wrote it (deroule-mesure.ts), counts and times only, never a word he erased.
 */
export type EnvoyerReponse = (
  texte: string,
  lien?: string,
  deroule?: DerouleEcrit,
) => Promise<IssueEnvoi>;

const RE_SANS_MONTANT = /\s*Sans montant\.?\s*$/u;
const RE_DEMANDE_UN_TRADE = /dernier trade|trade pris/iu;
const RE_ITEM = /^(\d+)\.\s+(.*)$/u;

/** A French number read in pairs (09 72 39 40 50) ; a short number stays whole. */
function enPaires(numero: string): string {
  return numero.length > 4 ? (numero.match(/\d{1,2}/g) ?? [numero]).join(' ') : numero;
}

/**
 * A field fits on the screen when it is no taller than the room the page leaves between its scroll paddings (the bar
 * below, an island above, globals.css). A taller one is aligned by its top: the caret could leave the screen.
 */
function tientDansLEcran(champ: HTMLElement): boolean {
  const racine = getComputedStyle(document.documentElement);
  const place =
    window.innerHeight -
    (parseFloat(racine.scrollPaddingTop) || 0) -
    (parseFloat(racine.scrollPaddingBottom) || 0);
  return champ.getBoundingClientRect().height <= place;
}

/** No subscription: the draft belongs to this tab and this field only ; React reads it again on each render. */
const sansAbonnement = () => () => {};
function lireBrouillon(cle: string): string | null {
  try {
    return window.sessionStorage.getItem(cle);
  } catch {
    // No storage (private window, blocked site data): the draft lives in the page only.
    return null;
  }
}
function garderBrouillon(cle: string, valeur: string): void {
  try {
    if (valeur) window.sessionStorage.setItem(cle, valeur);
    else window.sessionStorage.removeItem(cle);
  } catch {
    // Same as above: nothing to do, the text stays on screen.
  }
}

function Consigne({
  id,
  texte,
  videoId,
  onRevoir,
}: {
  id: string;
  texte: string;
  videoId: string | null;
  onRevoir?: Revoir | undefined;
}) {
  // Lines `1. ...` that follow each other are one ordered list ; the other lines are paragraphs.
  const groupes: (string | string[])[] = [];
  for (const ligne of texte
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)) {
    const item = RE_ITEM.exec(ligne);
    const dernier = groupes[groupes.length - 1];
    if (item) {
      if (Array.isArray(dernier)) dernier.push(item[2] ?? '');
      else groupes.push([item[2] ?? '']);
    } else groupes.push(ligne);
  }
  return (
    <div id={id} className="fx-question-consigne">
      {groupes.map((g, i) =>
        Array.isArray(g) ? (
          <ol key={i}>
            {g.map((item, j) => (
              <li key={j}>
                <Enligne texte={item} videoId={videoId} onRevoir={onRevoir} />
              </li>
            ))}
          </ol>
        ) : (
          <p key={i}>
            <Enligne texte={g} videoId={videoId} onRevoir={onRevoir} />
          </p>
        ),
      )}
    </div>
  );
}

/**
 * The numbers of an immediate danger, as the public health site gives them (sante.fr): two
 * calls, and a text message for who cannot speak or hear. They live here, not in `lib/safety`, which the rest of the
 * app shares.
 */
const URGENCES = [
  { numero: '15', lien: 'tel:15', mot: 'carte.aide.urgence.15' },
  { numero: '112', lien: 'tel:112', mot: 'carte.aide.urgence.112' },
  { numero: '114', lien: 'sms:114', mot: 'carte.aide.urgence.114' },
] as const;

/**
 * The verb a screen reader hears before a row's own content. An `aria-label` would replace that content: a blind member
 * heard « Appeler SOS Amitié » and never its number nor its hours.
 */
function Verbe({ sms = false }: { sms?: boolean }) {
  return <span className="sr-only">{COPY[sms ? 'carte.aide.ecrire' : 'carte.aide.appeler']} </span>;
}

function Aide({ ressources }: { ressources: readonly CrisisResource[] }) {
  return (
    <div className="fx-aide" role="status">
      <p className="fx-aide-titre">{COPY['carte.aide.titre']}</p>
      <p className="fx-aide-texte">{COPY['carte.aide.texte']}</p>
      <ul className="fx-aide-liste">
        {ressources.map((r) => (
          <li key={r.phone}>
            <a className="fx-aide-appel" href={`tel:${r.phone}`}>
              <Phone aria-hidden="true" strokeWidth={1.75} />
              <span className="fx-aide-numero">
                <Verbe />
                {enPaires(r.phone)}
              </span>
              <span className="fx-aide-detail">
                {r.name === r.phone
                  ? r.description
                  : `${r.name}, ${r.description.charAt(0).toLowerCase()}${r.description.slice(1)}`}
                {`, ${r.hours}`}
              </span>
            </a>
          </li>
        ))}
      </ul>
      <p className="fx-aide-titre">{COPY['carte.aide.urgence']}</p>
      {/* One row per number, like the listening lines: three targets side by side left 51 px to a word at 320 px, and a
          press could fall on a neighbour once the text is enlarged. */}
      <ul className="fx-aide-liste">
        {URGENCES.map((u) => {
          const sms = u.lien.startsWith('sms:');
          const Icone = sms ? MessageSquare : Phone;
          return (
            <li key={u.numero}>
              <a className="fx-aide-appel" href={u.lien}>
                <Icone aria-hidden="true" strokeWidth={1.75} />
                <span className="fx-aide-numero">
                  <Verbe sms={sms} />
                  {u.numero}
                </span>
                <span className="fx-aide-detail">{COPY[u.mot]}</span>
              </a>
            </li>
          );
        })}
      </ul>
      <p className="fx-aide-texte">{COPY['carte.aide.pays']}</p>
    </div>
  );
}

export function BlocQuestionLibre({
  id,
  consigne,
  videoId,
  onRevoir,
  envoyer,
  onFranchie,
  etatInitial,
  texteInitial,
  exemple = false,
  lien = false,
  note,
  recharger = () => window.location.reload(),
}: {
  /**
   * The question key `<module>.<id>`: it names the draft, never the field: a named
   * field leaves with a native submission, and in GET it went into the address of the page.
   */
  id: string;
  consigne: string;
  videoId: string | null;
  onRevoir?: Revoir | undefined;
  envoyer: EnvoyerReponse;
  onFranchie?: (() => void) | undefined;
  /** The atelier and the tests open a state directly ; a member always starts empty or from his draft. */
  etatInitial?: EtatQuestion | undefined;
  texteInitial?: string | undefined;
  /**
   * A worked example stands above the question in the card. The beginner's way says "Prends l'exemple ci-dessus":
   * without an example above, the sentence would send him to nothing, so it is shown only with one.
   */
  exemple?: boolean | undefined;
  /**
   * Product decision: card 8 offers, under his answer, one optional line for
   * the link of his TradingView chart. Empty, it blocks nothing ; filled, only an https address of tradingview.com leaves
   * (the journal's guard, on the server alone) ; another one comes back `invalid_link` with its sentence, his text kept.
   */
  lien?: boolean | undefined;
  /**
   * A short and frank note: what the app keeps, said under the module's first field, right
   * under the zone and named by it (`aria-describedby`). Never next to the crisis help: a member who wrote that he is not
   * well reads the numbers, never « pas de ta santé » under them.
   */
  note?: ReactNode;
  /** Reloads the page (a statement changed since it was read) ; the tests hand their own. */
  recharger?: (() => void) | undefined;
}) {
  const sansMontant = RE_SANS_MONTANT.test(consigne);
  const sansTrade = exemple && RE_DEMANDE_UN_TRADE.test(consigne);
  const texteConsigne = consigne.replace(RE_SANS_MONTANT, '');
  const base = useId();
  // A card the server sent but React never hydrated (a file of
  // the build lost, a slow phone) still took a click or Enter, and the browser sent the form itself, in GET, the
  // answer in the address: history, access log, Sentry ; nothing stored, no crisis level, no help. Until the form is
  // hydrated its button is natively disabled (`EnvoiGarde`, the only reader of the hydration), its fields
  // carry no name, and the form is a POST all the same ; `data-fx-brouillon` names the draft the inline recovery of the
  // layout keeps while React is not there.
  const cle = `fx-carte-brouillon:${id}`;
  // The draft is read during the render (after hydration ; the server reads none), never in an
  // effect, and never for a question served as answered: a card already crossed is not reopened by its old draft.
  const reprendre =
    texteInitial === undefined && etatInitial !== 'envoyee' && etatInitial !== 'aide';
  const brouillon = useSyncExternalStore(
    sansAbonnement,
    () => (reprendre ? lireBrouillon(cle) : null),
    () => null,
  );
  // `null` until the member types or sends: the field shows the draft ; from then on, his text is the field's own.
  const [saisie, setSaisie] = useState<string | null>(texteInitial ?? null);
  const texte = saisie ?? brouillon ?? '';
  const [etatPose, setEtat] = useState<EtatQuestion>(
    etatInitial ?? (texteInitial?.trim() ? 'en-cours' : 'vide'),
  );
  const etat: EtatQuestion = etatPose === 'vide' && texte.trim() ? 'en-cours' : etatPose;
  const [ressources, setRessources] = useState<readonly CrisisResource[]>(
    etatInitial === 'aide' ? CRISIS_RESOURCES_FR : [],
  );
  // The statement changed since the page was read (`content_changed`): every new try would be refused
  // the same way, so the screen offers to reload the page, never "Réessayer" ; the draft survives the reload.
  const [perime, setPerime] = useState(false);
  // The send went over the bound of free texts (`rate_limited`): its sentence says when to send again.
  const [limite, setLimite] = useState(false);
  // The link is kept in the tab like the text, under its own key, and read the same way (never in an
  // effect): « Recharger la page » brings back both.
  const cleLien = `${cle}:lien`;
  const lienGarde = useSyncExternalStore(
    sansAbonnement,
    () => (lien && reprendre ? lireBrouillon(cleLien) : null),
    () => null,
  );
  const [adresseSaisie, setAdresse] = useState<string | null>(null);
  const adresse = adresseSaisie ?? lienGarde ?? '';
  const [lienRefuse, setLienRefuse] = useState(false);
  // An answer stored before this one (another tab): the card is crossed, his new text was not added.
  const [deja, setDeja] = useState(false);
  // The déroulé of this answer (deroule-mesure.ts): born at the field's first render in the browser, it is handed
  // lengths, instants and the browser's input type only, never his text: a word he erases cannot leave.
  const mesure = useRef<MesureEcrit | null>(null);
  if (mesure.current === null) mesure.current = mesurerEcrit();
  useEffect(() => {
    const surVisibilite = () => mesure.current?.visibilite(document.visibilityState === 'hidden');
    // A page opened in a background tab is hidden from the start: its hidden time counts from the display, never as
    // a long hesitation before the first keystroke.
    if (document.visibilityState === 'hidden') mesure.current?.visibilite(true);
    document.addEventListener('visibilitychange', surVisibilite);
    return () => document.removeEventListener('visibilitychange', surVisibilite);
  }, []);

  const termine = etat === 'envoyee' || etat === 'aide';
  const vide = texte.trim() === '';
  // The button that held the focus leaves the document when the answer is stored (« Franchi » takes
  // its place) ; the browser would leave the focus on the body. It goes to the stored outcome, unless held elsewhere.
  const etatLu = useRef<HTMLParagraphElement>(null);
  const venantDEnvoyer = useRef(false);
  // A press of the finger or the mouse that is about to focus the field (it already puts the caret where it lands).
  const parPointeur = useRef(false);
  // The last focus he lost, he lost with the window: the field was still the active element.
  const fenetreQuittee = useRef(false);
  useEffect(() => {
    if (!termine || !venantDEnvoyer.current) return;
    venantDEnvoyer.current = false;
    if (focusPerdu()) etatLu.current?.focus();
  }, [termine]);

  const ecrire = (valeur: string) => {
    setSaisie(valeur);
    if (!termine && etat !== 'envoi') setEtat(valeur.trim() ? 'en-cours' : 'vide');
    garderBrouillon(cle, valeur);
  };

  const repondre = async (e?: FormEvent) => {
    e?.preventDefault();
    if (vide || etat === 'envoi' || termine || perime) return;
    // A field still showing the draft of this tab started from it.
    if (saisie === null && brouillon) mesure.current?.reprendreBrouillon();
    mesure.current?.envoi();
    const deroule = mesure.current?.figer();
    // The link is judged by the server alone, never here: a refusal on this screen would leave his
    // answer unmeasured, and a text of distress with a wrong link would show no help. The server refuses it with
    // the crisis level of his answer (`invalid_link`).
    const lienEnvoye = lien ? adresse.trim() : '';
    // The text sent is held by the field: a stored answer removes the draft, the field keeps showing what was sent.
    setSaisie(texte);
    setAdresse(adresse);
    setEtat('envoi');
    try {
      const issue = await envoyer(texte, lienEnvoye || undefined, deroule);
      const aide = getCrisisResources(issue.niveau);
      setRessources(aide);
      venantDEnvoyer.current = true;
      if (issue.deja) {
        setDeja(true);
        // His link was not added either: never shown read-only as if it had been kept.
        setAdresse('');
      }
      setEtat(aide.length > 0 ? 'aide' : 'envoyee');
      try {
        window.sessionStorage.removeItem(cle);
        window.sessionStorage.removeItem(cleLien);
      } catch {
        // The draft stays ; the answer is stored.
      }
      onFranchie?.();
    } catch (err) {
      // A refused write still carries the crisis level the server measured: the help shows next to the error,
      // the text and its draft stay, the card is not crossed, and the member may try again.
      if (err instanceof ReponseNonEnregistree) setRessources(getCrisisResources(err.niveau));
      // The server refused the link alone (its guard read again): nothing was stored, the link's sentence says why.
      if (err instanceof ReponseNonEnregistree && err.raison === 'invalid_link') {
        setLienRefuse(true);
        setEtat('en-cours');
        return;
      }
      setPerime(err instanceof ReponseNonEnregistree && err.raison === 'content_changed');
      setLimite(err instanceof ReponseNonEnregistree && err.raison === 'rate_limited');
      setEtat('erreur');
    }
  };

  const aide = etat === 'aide' || ressources.length > 0;
  const message =
    etat === 'en-cours'
      ? // After a refused link, its own sentence speaks ; « kept in this tab » would read as the link kept.
        lienRefuse
        ? ''
        : COPY['carte.question.brouillon']
      : etat === 'envoi'
        ? COPY['carte.question.envoi']
        : etat === 'erreur'
          ? COPY[
              perime
                ? 'carte.question.perimee'
                : limite
                  ? 'carte.question.limite'
                  : 'carte.question.erreur'
            ]
          : termine
            ? COPY[deja ? 'carte.question.deja' : 'carte.question.envoyee']
            : '';

  return (
    <section className="fx-question" data-etat={etat} aria-labelledby={`${base}-libelle`}>
      <p id={`${base}-libelle`} className="fx-question-libelle">
        {COPY['carte.question.libelle']}
      </p>
      <Consigne
        id={`${base}-consigne`}
        texte={texteConsigne}
        videoId={videoId}
        onRevoir={onRevoir}
      />
      {sansMontant || sansTrade ? (
        <div className="fx-question-rappels">
          {sansMontant ? (
            <span className="fx-question-rappel">{COPY['carte.question.sans-montant']}</span>
          ) : null}
          {sansTrade ? (
            <p className="fx-question-sans-trade">{COPY['carte.question.sans-trade']}</p>
          ) : null}
        </div>
      ) : null}
      <form className="fx-question-formulaire" method="post" data-fx-garde="" onSubmit={repondre}>
        <textarea
          className="fx-question-zone"
          data-fx-brouillon={cle}
          value={texte}
          // WCAG 2.4.11: a browser brings the caret alone into view, so a field reached by Tab at the bottom of a phone kept
          // its last lines under the bar ; here its whole box, above the page's scroll padding (globals.css). Only a focus
          // from the keyboard: under a finger or a mouse the page must not move between the press and the release ; and
          // only a field that fits on the screen.
          onPointerDown={(e) => {
            parPointeur.current = document.activeElement !== e.currentTarget;
            // A mouse focuses at its press: once released, anywhere on the page (a middle button gives no focus), the press
            // is over. Not a finger: the browser gives its focus after the release.
            if (e.pointerType === 'mouse')
              window.addEventListener('pointerup', () => (parPointeur.current = false), {
                once: true,
              });
          }}
          // A press that turns into a swipe of the page brings no focus: it is forgotten.
          onPointerCancel={() => {
            parPointeur.current = false;
          }}
          // The window goes away, the field stays the active element: the browser gives the focus back when the window
          // returns, before the press that brought it back. That focus is not one from the keyboard either.
          onBlur={(e) => {
            fenetreQuittee.current = document.activeElement === e.currentTarget;
          }}
          onFocus={(e) => {
            const auPointeur = parPointeur.current;
            const auRetour = fenetreQuittee.current;
            parPointeur.current = false; // one press, one focus
            if (auPointeur || auRetour || !tientDansLEcran(e.currentTarget)) return;
            e.currentTarget.scrollIntoView?.({ block: 'nearest', behavior: 'instant' });
          }}
          onChange={(e) => {
            grandir(e.target);
            // Lengths and the browser's input type only, never his text (no input type in tests: the drop of length
            // is enough to count an erasure).
            if (saisie === null && brouillon) mesure.current?.reprendreBrouillon();
            mesure.current?.saisie(
              texte.length,
              e.target.value.length,
              (e.nativeEvent as InputEvent).inputType,
            );
            ecrire(e.target.value);
          }}
          readOnly={termine || etat === 'envoi'}
          aria-labelledby={`${base}-consigne`}
          aria-describedby={note && !aide ? `${base}-note` : undefined}
          placeholder={COPY['carte.question.placeholder']}
          rows={3}
        />
        {note && !aide ? (
          <p id={`${base}-note`} className="fx-garde">
            {note}
          </p>
        ) : null}
        {lien && (!termine || adresse.trim()) ? (
          <div className="fx-question-lien">
            <label htmlFor={`${base}-lien`} className="fx-question-lien-libelle">
              {COPY['carte.lien.libelle']}
            </label>
            {/* Text, not `url`: a native check would stop the form with the browser's own bubble, never this sentence. */}
            <input
              id={`${base}-lien`}
              className="fx-question-lien-champ"
              data-fx-brouillon={cleLien}
              type="text"
              inputMode="url"
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              maxLength={TRADINGVIEW_URL_MAX}
              value={adresse}
              onChange={(e) => {
                setAdresse(e.target.value);
                setLienRefuse(false);
                garderBrouillon(cleLien, e.target.value);
              }}
              readOnly={termine || etat === 'envoi'}
              // Enter here (the reflex of an address bar, « Aller » on a phone) never sends his answer,
              // which is written once and for good: the key does nothing in this field, his answer leaves by its button.
              enterKeyHint="done"
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.preventDefault();
              }}
              aria-describedby={`${base}-lien-aide`}
              aria-invalid={lienRefuse ? 'true' : undefined}
            />
            <p id={`${base}-lien-aide`} className="fx-question-lien-aide" aria-live="polite">
              {COPY[lienRefuse ? 'carte.lien.invalide' : 'carte.lien.aide']}
            </p>
          </div>
        ) : null}
        <div className="fx-question-pied">
          <p ref={etatLu} tabIndex={-1} className="fx-question-etat" aria-live="polite">
            {message}
          </p>
          {termine ? (
            <p className="fx-question-franchi">
              <Check aria-hidden="true" strokeWidth={2} />
              {COPY['carte.question.franchie']}
            </p>
          ) : perime ? (
            <button type="button" className="fx-btn" onClick={recharger}>
              {COPY['carte.question.recharger']}
            </button>
          ) : (
            <EnvoiGarde
              className="fx-btn"
              aria-disabled={vide || etat === 'envoi' ? 'true' : undefined}
            >
              {etat === 'erreur'
                ? COPY['carte.question.reessayer']
                : COPY['carte.question.repondre']}
              {etat === 'erreur' ? null : <ChevronRight aria-hidden="true" strokeWidth={2} />}
            </EnvoiGarde>
          )}
        </div>
      </form>
      {aide ? <Aide ressources={ressources} /> : null}
    </section>
  );
}
