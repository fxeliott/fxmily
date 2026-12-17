'use client';

import { useId, useState, type CSSProperties } from 'react';

import { Enligne } from '../bloc-texte';
import { yDe } from '@/lib/pedagogie/gravure/m25b-marche';
import {
  BOUGIES,
  COTES,
  DEMI,
  ENTREE,
  FOIS_MECHES,
  RISQUE_MECHES,
  RISQUE_ZONE,
  SORTIE,
  X_ENTREE,
  ZONE,
  audessus,
  places,
  reste,
  risque,
} from '@/lib/pedagogie/gravure/un-stop-plus-large';

import { SurfaceSchema, useMouvementPermis, type SchemaProps } from './commun';
import { Marche, partDe, sansPoint } from './m25b-marche';
import { Fil, tendre } from './m4a-marche';
import { Tenue, type Avance } from './tenue';

/**
 * Module 5, « ton RR dépend de ton stop »: one sell in the zone a push left from, and two measures side by side after the
 * same market. Over the entry, a thick thread: the risk, up to its stop. Under it, a fine one, down to the zone he leaves in, and
 * a pearl each time the risk fits: that is the RR, seen. The first stop stands above the wicks, and stays. The second
 * one, the hand pulls it from there to above the whole zone: the pearls spread by the same step, and the third one goes
 * out at the edge of the exit. The sentence of this stop comes when it is true. No number is written: the card asks for it
 * just after, and nothing is drawn after the entry.
 */
const poserRisque = (cote: HTMLElement | null, r: number) => {
  if (!cote) return;
  const p = places(r);
  cote.querySelectorAll<HTMLElement>('[data-place]').forEach((e) => {
    e.style.top = partDe(yDe(p[Number(e.dataset['place'])] ?? ENTREE));
  });
  tendre(cote.querySelector('[data-fil="risque"]'), yDe(ENTREE + r), yDe(ENTREE));
  cote.style.setProperty('--fx-large-reste', reste(r).toFixed(3));
};
const elargir: Avance = (t, racine) => {
  const r = risque(t);
  poserRisque(racine.querySelector('[data-cote="zone"]'), r);
  // On its own line, never on the plate: nothing else is restyled at each step.
  const phrase = racine.querySelector<HTMLElement>('[data-nom="zone"]');
  phrase?.style.setProperty('--fx-large-dit', audessus(r).toFixed(3));
};

function Cote({ cote, r }: { cote: keyof typeof COTES; r: number }) {
  const p = places(r);
  const la = { left: partDe(COTES[cote]) };
  const stop = { ...la, top: partDe(yDe(p[0]!)) };
  return (
    <div
      className="fx-large-cote"
      data-cote={cote}
      style={{ '--fx-large-reste': reste(r).toFixed(3) } as CSSProperties}
    >
      {cote === 'zone' ? <span className="fx-main-halo" data-place="0" style={stop} /> : null}
      {cote === 'meches' ? <span className="fx-large-stop" style={{ top: stop.top }} /> : null}
      <Fil nom="chemin" x={COTES[cote]} de={yDe(ENTREE)} a={yDe(SORTIE.haut)} />
      <Fil nom="risque" x={COTES[cote]} de={yDe(p[0]!)} a={yDe(ENTREE)} />
      {p.slice(1).map((prix, k) => (
        <span
          key={k}
          className="fx-large-fois"
          data-place={k + 1}
          data-rang={k + 1 === FOIS_MECHES ? 'dernier' : 'fois'}
          style={{ ...la, top: partDe(yDe(prix)) }}
        />
      ))}
      <span className="fx-main-pose fx-large-entree" style={{ ...la, top: partDe(yDe(ENTREE)) }} />
      <span
        className={`fx-main-pose ${cote === 'zone' ? 'fx-large-tenu' : 'fx-large-decide'}`}
        data-place="0"
        style={stop}
      />
    </div>
  );
}

const NOMS = ['meches', 'zone'] as const;
const PLACE = {
  '--fx-large-zone': partDe(yDe(ZONE.haut)),
  '--fx-large-zone-h': partDe(ZONE.haut - ZONE.bas),
  '--fx-large-sortie': partDe(yDe(SORTIE.haut)),
  '--fx-large-sortie-h': partDe(SORTIE.haut - SORTIE.bas),
  '--fx-large-entree': partDe(yDe(ENTREE)),
  '--fx-large-depuis': partDe(X_ENTREE),
  '--fx-large-court': partDe(COTES.meches),
  '--fx-large-large': partDe(COTES.zone),
  '--fx-large-stop': partDe(yDe(ENTREE + RISQUE_MECHES)),
  '--fx-large-loin': partDe(yDe(ENTREE + RISQUE_ZONE)),
} as CSSProperties;

export function Schema({ id, lignes, videoId, onRevoir }: SchemaProps) {
  const [tour, setTour] = useState(0);
  const permis = useMouvementPermis();
  const cle = useId();
  const [, sortie] = sansPoint(lignes[0] ?? '').split(', ');
  return (
    <SurfaceSchema
      id={id}
      className="fx-large"
      onRejouer={permis ? () => setTour((t) => t + 1) : undefined}
    >
      <p className="fx-large-meme" id={`${cle}-0`}>
        <Enligne texte={lignes[0] ?? ''} videoId={videoId} onRevoir={onRevoir} />
      </p>
      <Tenue
        rejeu={tour}
        duree={2400}
        decritPar={lignes.map((_, i) => `${cle}-${i}`).join(' ')}
        onAvance={elargir}
      >
        <div className="fx-large-dessin" style={PLACE}>
          <div className="fx-large-scene" aria-hidden="true">
            <span className="fx-large-zone" />
            <span className="fx-large-sortie" />
            <span className="fx-large-niveau" />
            <Cote cote="meches" r={RISQUE_MECHES} />
            <Cote cote="zone" r={RISQUE_ZONE} />
            <Marche bougies={BOUGIES} demi={DEMI} />
            <span className="fx-large-mot">{sortie}</span>
          </div>
          <div className="fx-large-noms">
            {lignes.slice(1).map((ligne, k) => (
              <p key={k} id={`${cle}-${k + 1}`} data-nom={NOMS[k]}>
                <Enligne texte={sansPoint(ligne)} videoId={videoId} onRevoir={onRevoir} />
              </p>
            ))}
          </div>
        </div>
      </Tenue>
    </SurfaceSchema>
  );
}
