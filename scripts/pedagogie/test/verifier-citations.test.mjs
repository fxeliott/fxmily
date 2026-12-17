// Banc de verifier-citations.mjs : node test/verifier-citations.test.mjs -> OK n/n (code 0) ou KO ... (code 1).
// Fixtures FICTIVES sous test/citations/ (identifiant 1000000001, texte invente) : reference cues.json,
// temoin Vimeo VTT (corpus/vtt, zone cassee de 60 a 90 s), transcript lexical (corpus/sources).
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  langueMesuree,
  mesurerAncres,
  mesurerPistes,
  mesurerTitres,
  jugerTitre,
  fabriquerRacine,
} from '../verifier-citations.mjs';
import { validerSchemas } from '../pipeline.mjs';

const ICI = dirname(fileURLToPath(import.meta.url));
const OUTIL = join(ICI, '..', 'verifier-citations.mjs');
const F = join(ICI, 'citations');
const RACINE = join(F, 'racine');
const tmp = () => mkdtempSync(join(tmpdir(), 'citations-banc-'));
const lancer = (...a) => spawnSync(process.execPath, [OUTIL, ...a], { encoding: 'utf8' });
const lignes = (s) => s.trim().split(/\r?\n/);
// espace insecable ecrite par son code : un caractere invisible dans la source ne se relit pas
const NBSP = String.fromCharCode(0xa0);

const cas = [];
const test = (nom, fn) => cas.push({ nom, fn });
const egal = (a, b, quoi) => {
  if (JSON.stringify(a) !== JSON.stringify(b))
    throw new Error(`${quoi} : attendu ${JSON.stringify(b)}, obtenu ${JSON.stringify(a)}`);
};
/** Copie de la racine fictive, avec une retouche du manifeste et du transcript. */
function copieRacine({ manifeste, transcript } = {}) {
  const r = join(tmp(), 'r');
  cpSync(RACINE, r, { recursive: true });
  const pm = join(r, 'corpus', 'MANIFESTE.json');
  if (manifeste) {
    const m = JSON.parse(readFileSync(pm, 'utf8'));
    manifeste(m.ids['1000000001']);
    writeFileSync(pm, JSON.stringify(m));
  }
  if (transcript !== undefined)
    writeFileSync(join(r, 'corpus', 'sources', '1000000001.txt'), transcript);
  return r;
}
/** Un dossier de cours d'un seul fichier a.md. */
function cours(texte) {
  const c = tmp();
  writeFileSync(join(c, 'a.md'), texte);
  return c;
}

// ---- pistes
test('pistes saines : reference cues.json listee APRES un temoin VTT, le non servi est ignore', () => {
  egal(
    mesurerPistes(join(RACINE, 'corpus', 'MANIFESTE.json')),
    ['PISTE 1000000001 fr 9', 'PISTES 1'],
    'sortie',
  );
});
test('pistes CLI : reference asr-local en cues.json et temoin Vimeo en VTT, code 0', () => {
  const r = lancer('--pistes', join(RACINE, 'corpus', 'MANIFESTE.json'));
  egal([r.status, lignes(r.stdout)], [0, ['PISTE 1000000001 fr 9', 'PISTES 1']], 'sortie');
});
// La regle change, un chemin de piste absolu est refuse (test suivant) ; la langue se mesure sur un
// chemin relatif au parent de corpus/.
const manifestePiste = (fichier) =>
  JSON.stringify({
    ids: { 1000000001: { servi: true, pistes: [{ role: 'reference', fichier }] } },
  });
test('pistes : reference anglaise en VTT relatif -> PISTE-NON-FR', () => {
  const d = tmp();
  mkdirSync(join(d, 'corpus'));
  writeFileSync(
    join(d, 'l.vtt'),
    'WEBVTT\n\n00:00:00.000 --> 00:00:03.000\nthe market goes up when buyers are stronger than sellers\n',
  );
  writeFileSync(join(d, 'corpus', 'm.json'), manifestePiste('l.vtt'));
  egal(
    mesurerPistes(join(d, 'corpus', 'm.json')),
    ['PISTE 1000000001 en 1', 'PISTE-NON-FR 1000000001', 'PISTES 1'],
    'sortie',
  );
});
test('V4-m3 (F5) : chemin de piste absolu (lecteur, chemin de bash) -> FAIL-AVEUGLE, code 2', () => {
  const d = tmp();
  mkdirSync(join(d, 'corpus'));
  writeFileSync(
    join(d, 'l.vtt'),
    'WEBVTT\n\n00:00:00.000 --> 00:00:03.000\nle prix monte quand les acheteurs dominent le marche\n',
  );
  const pm = join(d, 'corpus', 'm.json');
  const essai = (fichier) => {
    writeFileSync(pm, manifestePiste(fichier));
    const r = lancer('--pistes', pm);
    return [r.status, /^FAIL-AVEUGLE chemin de piste absolu/.test(r.stderr), r.stderr.trim()];
  };
  const a = essai(join(d, 'l.vtt'));
  const b = essai('/tmp/l.vtt');
  egal([a[0], a[1], b[0], b[1]], [2, true, 2, true], `${a[2]} | ${b[2]}`);
});
test('pistes : id servi sans piste reference -> PISTE-ABSENTE, non compte', () => {
  const d = tmp();
  writeFileSync(
    join(d, 'm.json'),
    JSON.stringify({
      ids: { 1000000001: { servi: true, pistes: [{ role: 'temoin', fichier: 'x.vtt' }] } },
    }),
  );
  egal(mesurerPistes(join(d, 'm.json')), ['PISTE-ABSENTE 1000000001', 'PISTES 0'], 'sortie');
});
test('langue : fr, en, mixte, inconnue ; "l or" et "par an" ne comptent pas en anglais', () => {
  egal(langueMesuree(['le prix de l or monte une fois par an et il est haut']).langue, 'fr', 'fr');
  egal(langueMesuree(['the price is high and it goes up']).langue, 'en', 'en');
  egal(langueMesuree(['le prix the price de it est is']).langue, 'mixte', 'mixte');
  egal(langueMesuree(['EURUSD 1.0850']).langue, 'inconnue', 'inconnue');
});
test('pistes CLI : manifeste absent -> code 2 et FAIL-AVEUGLE', () => {
  const r = lancer('--pistes', join(tmp(), 'absent.json'));
  egal(r.status, 2, 'code');
  egal(/^FAIL-AVEUGLE /.test(r.stderr), true, 'stderr');
});
test('pistes CLI : fichier de piste declare mais absent -> code 2', () => {
  const d = tmp();
  writeFileSync(
    join(d, 'm.json'),
    JSON.stringify({
      ids: {
        1000000001: { servi: true, pistes: [{ role: 'reference', fichier: 'nulle-part.vtt' }] },
      },
    }),
  );
  egal(lancer('--pistes', join(d, 'm.json')).status, 2, 'code');
});

// ---- titres
test('titres sains : CHAPITRES 2, aucun defaut, run.json ignore', () => {
  egal(mesurerTitres(RACINE), ['CHAPITRES 2'], 'sortie');
});
test('titres : titre non dit, borne fausse, trou -> trois familles de lignes', () => {
  const r = join(tmp(), 'r');
  cpSync(RACINE, r, { recursive: true });
  const p = join(r, 'chapitres', '1000000001.json');
  const d = JSON.parse(readFileSync(p, 'utf8'));
  // Titre reecrit permis, ses mots de sens gardes :
  // « la lecture du graphique » reunit des mots dits aux cues 0 et 2, il est donc admis ; seul un mot invente rougit.
  d.chapitres[0].titre = 'la lecture du graphique boursier';
  d.chapitres[1].debutMs = 61000;
  d.chapitres[1].cueDebut = 6;
  writeFileSync(p, JSON.stringify(d));
  egal(
    mesurerTitres(r),
    [
      'CHAPITRES 2',
      'TITRE-HORS-CUES 1000000001 1',
      'BORNE-HORS-CUE 1000000001 2',
      'CHAPITRE-NON-CONTIGU 1000000001 2',
    ],
    'sortie',
  );
});
test('titres : indices hors des cues -> titre et borne rouges, sans exception', () => {
  const r = join(tmp(), 'r');
  cpSync(RACINE, r, { recursive: true });
  const p = join(r, 'chapitres', '1000000001.json');
  const d = JSON.parse(readFileSync(p, 'utf8'));
  d.chapitres[1].cueFin = 40;
  writeFileSync(p, JSON.stringify(d));
  const s = mesurerTitres(r);
  egal(
    s.includes('TITRE-HORS-CUES 1000000001 2') && s.includes('BORNE-HORS-CUE 1000000001 2'),
    true,
    JSON.stringify(s),
  );
});
test('titres : titre au cue milieu accepte, titre dit en seconde moitie -> TITRE-HORS-PREMIERE-MOITIE', () => {
  const r = join(tmp(), 'r');
  cpSync(RACINE, r, { recursive: true });
  const p = join(r, 'chapitres', '1000000001.json');
  const d = JSON.parse(readFileSync(p, 'utf8'));
  // chapitre 1 = cues 0..4, milieu 2 : le titre commence au cue 2, accepte (borne incluse)
  d.chapitres[0].titre = 'une trace sur le graphique';
  // chapitre 2 = cues 5..8, milieu 6,5 : le titre commence au cue 8, refuse
  d.chapitres[1].titre = 'relire son carnet le dimanche';
  writeFileSync(p, JSON.stringify(d));
  egal(mesurerTitres(r), ['CHAPITRES 2', 'TITRE-HORS-PREMIERE-MOITIE 1000000001 2'], 'sortie');
});
test('titres : la premiere occurrence compte, et un titre a cheval commence a son premier cue', () => {
  const r = join(tmp(), 'r');
  cpSync(RACINE, r, { recursive: true });
  const p = join(r, 'chapitres', '1000000001.json');
  const d = JSON.parse(readFileSync(p, 'utf8'));
  d.chapitres[0].titre = 'il se repose une vague'; // cues 1 et 2 : commence au cue 1, milieu 2
  d.chapitres[1].titre = 'le carnet'; // dit aux cues 6 et 8 : la premiere occurrence (6) compte
  writeFileSync(p, JSON.stringify(d));
  egal(mesurerTitres(r), ['CHAPITRES 2'], 'sortie');
});
// ---- titres reecrits : mots de sens tous dits, ensemble, tot, sans tic
const cuesTitre = (textes) => new Map(textes.map((t, i) => [i, t]));
const C12 = cuesTitre([
  'Aujourd hui on parle du pilote de Formule 1.',
  'Le pilote numero un freine tard.',
  'Le pilote numero deux freine tot.',
  'Sur le circuit la difference se voit.',
  'On compare les deux pilotes sur le circuit.',
  'Encore une chose sur le circuit.',
  'Le circuit demande de la patience.',
  'La patience paie toujours.',
  'Passons au ski maintenant.',
  'Le pilote de ski descend la piste.',
  'Il choisit sa trajectoire avant la porte.',
  'La trajectoire se prepare en haut.',
]);
test('jugerTitre : titre reecrit dans ses mots accepte (ordre change, mot-outil ajoute, pluriel)', () => {
  const j = jugerTitre('Deux pilotes de Formule 1 sur le circuit', C12, 0, 11);
  egal([j.dit, j.tard, j.tics], [true, false, []], JSON.stringify(j));
});
test('jugerTitre : un mot de sens invente -> non dit', () => {
  egal(jugerTitre('Deux pilotes de rallye', C12, 0, 11).dit, false, 'rallye');
  egal(jugerTitre('Le pilote de Formule 2', C12, 0, 11).dit, false, 'nombre absent');
});
test('jugerTitre : mots dits trop loin les uns des autres (fenetre de 12 cues) -> non dit', () => {
  // Regle changee (FENETRE_TITRE passe de 5 a 12 cues, une idee dite en une minute au plus) :
  // l'ecart de 10 cues du C12 tient desormais dans la fenetre ; « Formule » au cue 0 et « trajectoire » au cue 14 : jamais
  // ensemble dans 12 cues.
  const loin = cuesTitre([
    'Deux pilotes de Formule 1 sur le circuit.',
    ...Array.from({ length: 13 }, () => 'On regarde la suite.'),
    'La trajectoire se prepare en haut.',
  ]);
  egal(jugerTitre('Formule 1 et trajectoire', loin, 0, 14).dit, false, 'fenetre');
  egal(jugerTitre('Formule 1 et trajectoire', C12, 0, 11).dit, true, 'ecart de 10 cues, dans 12');
});
test('jugerTitre : titre dont les mots ne sont reunis qu en seconde moitie -> tard (cas du chapitre du ski)', () => {
  // « pilote » est dit des le cue 0, mais « ski » n'arrive qu'au cue 8 : le titre n'est reuni qu'au cue 8 > 5,5
  const j = jugerTitre('Le pilote de ski', C12, 0, 11);
  egal([j.dit, j.tard, j.position], [true, true, 8], JSON.stringify(j));
});
test('jugerTitre : tic de l oral nomme, et retire avant de juger les mots', () => {
  const j = jugerTitre('en fait le pilote de Formule 1 ici', C12, 0, 11);
  egal([j.dit, j.tics.sort()], [true, ['en fait', 'ici']], JSON.stringify(j));
});
test('jugerTitre : titre fait de seuls mots-outils -> non dit', () => {
  egal(jugerTitre('de la', C12, 0, 11).dit, false, 'vide de sens');
});
test('titres : TITRE-TIC et TITRE-TROP-LONG comptes par --titres', () => {
  const r = join(tmp(), 'r');
  cpSync(RACINE, r, { recursive: true });
  const p = join(r, 'chapitres', '1000000001.json');
  const d = JSON.parse(readFileSync(p, 'utf8'));
  d.chapitres[0].titre = 'du coup la lecture du marche';
  d.chapitres[1].titre = 'le carnet de bord se remplit apres chaque seance jamais';
  writeFileSync(p, JSON.stringify(d));
  egal(
    mesurerTitres(r),
    ['CHAPITRES 2', 'TITRE-TIC 1000000001 1', 'TITRE-TROP-LONG 1000000001 2'],
    'sortie',
  );
});
// Decision F1 : un seul juge des titres, longueur comprise (j.long, au compte de mots() : une elision compte deux mots).
test('titre de 8 mots aux espaces dont une elision -> long, et TITRE-TROP-LONG', () => {
  const t8 = "prendre la position d'achat sur le petit sommet";
  const r = join(tmp(), 'r');
  cpSync(RACINE, r, { recursive: true });
  const p = join(r, 'chapitres', '1000000001.json');
  const d = JSON.parse(readFileSync(p, 'utf8'));
  d.chapitres[1].titre = t8;
  writeFileSync(p, JSON.stringify(d));
  egal(
    [
      t8.split(' ').length,
      jugerTitre(t8, C12, 0, 11).long,
      jugerTitre('', C12, 0, 11).long,
      jugerTitre('la lecture du marche', C12, 0, 11).long,
      mesurerTitres(r).includes('TITRE-TROP-LONG 1000000001 2'),
    ],
    [8, true, true, false, true],
    'juge unique',
  );
});
test('titres CLI : dossier chapitres absent -> code 2', () => {
  egal(lancer('--titres', tmp()).status, 2, 'code');
});
test('temoin-titres CLI : un TITRE-HORS-CUES et un TITRE-HORS-PREMIERE-MOITIE, code 0', () => {
  const r = lancer('--temoin-titres', tmp());
  egal(r.status, 0, 'code');
  egal(
    lignes(r.stdout),
    ['CHAPITRES 2', 'TITRE-HORS-PREMIERE-MOITIE 1000000001 1', 'TITRE-HORS-CUES 1000000001 2'],
    'sortie',
  );
});
test('fabriquerRacine saine rend 0 defaut (la meme fonction que le temoin)', () => {
  egal(mesurerTitres(fabriquerRacine(join(tmp(), 'r'))), ['CHAPITRES 2'], 'sortie');
});

// ---- ancres de cours : reference, temoin independant, transcript
test('ancres saines : ANCRES 2 ; la premiere corroboree par le VTT, la seconde (zone cassee) par le transcript', () => {
  egal(mesurerAncres(join(F, 'cours'), RACINE), ['ANCRES 2'], 'sortie');
});
test('ancres : verbatim present dans la SEULE reference -> ANCRE-NON-CORROBOREE', () => {
  // la reference dit "graphique", le temoin Vimeo "graphe", le transcript ne porte pas la phrase
  egal(
    mesurerAncres(cours('[1000000001 00:10] « laisse une trace sur le graphique »\n'), RACINE),
    ['ANCRES 1', 'ANCRE-NON-CORROBOREE a.md 1000000001 00:10'],
    'sortie',
  );
});
test('ancres : temoin Vimeo a plus ou moins 30 s corrobore ; au-dela, non', () => {
  const r = copieRacine({ transcript: 'rien de commun\n' });
  // le VTT porte la phrase entre 4 et 9,5 s : une ancre a 25 s la trouve dans sa fenetre de 30 s
  egal(
    mesurerAncres(cours('[1000000001 00:25] « il pousse puis il se repose »\n'), r),
    ['ANCRES 1'],
    'dans 30 s',
  );
  const c2 = cours('[1000000001 00:05] « quand la foule qui vend recule »\n');
  egal(mesurerAncres(c2, r), ['ANCRES 1'], 'VTT a 21 s, 16 s plus loin');
  const pc = join(r, 'corpus', 'vtt', '1000000001.vtt');
  const vtt = readFileSync(pc, 'utf8').replace(
    '00:00:21.000 --> 00:00:28.000',
    '00:00:40.000 --> 00:00:45.000',
  );
  writeFileSync(pc, vtt);
  egal(
    mesurerAncres(c2, r),
    ['ANCRES 1', 'ANCRE-NON-CORROBOREE a.md 1000000001 00:05'],
    'reference a moins de 30 s, temoin a 35 s',
  );
});
test('ancres : transcript, 4 mots consecutifs ne corroborent pas, 5 corroborent', () => {
  const c = cours('[1000000001 00:16] « la foule qui achète et la foule qui vend »\n');
  egal(
    mesurerAncres(c, copieRacine({ transcript: 'la foule qui achete ailleurs\n' })),
    ['ANCRES 1', 'ANCRE-NON-CORROBOREE a.md 1000000001 00:16'],
    '4-gramme',
  );
  egal(
    mesurerAncres(c, copieRacine({ transcript: 'dit-il, la foule qui achete et puis\n' })),
    ['ANCRES 1'],
    '5-gramme',
  );
});
test('ancres : minute en zone cassee -> seul le transcript corrobore, meme si le VTT porte le verbatim', () => {
  const c = cours('[1000000001 01:07] « se remplit après chaque séance, jamais pendant »\n');
  const sans = 'le carnet de bord et rien d autre\n';
  egal(
    mesurerAncres(c, copieRacine({ transcript: sans })),
    ['ANCRES 1', 'ANCRE-NON-CORROBOREE a.md 1000000001 01:07'],
    'zone, transcript muet',
  );
  // contre-epreuve : sans la zone, le meme VTT corrobore ; c'est bien la zone qui refuse
  egal(
    mesurerAncres(
      c,
      copieRacine({
        transcript: sans,
        manifeste: (e) => {
          e.zonesCassees = [];
        },
      }),
    ),
    ['ANCRES 1'],
    'sans zone',
  );
});
test('ancres : minute en zone -> meme un cue temoin HORS zone, dans les 30 s, ne corrobore pas', () => {
  const c = cours('[1000000001 01:03] « passons maintenant au carnet de bord »\n');
  const r = copieRacine({
    transcript: 'rien de commun\n',
    manifeste: (e) => {
      e.zonesCassees = [{ debutMs: 62000, finMs: 90000, origine: 'vimeo-fr-x-autogen' }];
    },
  });
  const pc = join(r, 'corpus', 'vtt', '1000000001.vtt');
  // cue temoin de 58 s a 61,5 s : hors de la zone (62..90 s), dans la fenetre de la minute 63 s
  const cue = '00:00:58.000 --> 00:01:01.500\npassons maintenant au carnet de bord\n\n';
  writeFileSync(pc, readFileSync(pc, 'utf8').replace('00:01:00.000 -->', `${cue}00:01:00.000 -->`));
  egal(mesurerAncres(c, r), ['ANCRES 1', 'ANCRE-NON-CORROBOREE a.md 1000000001 01:03'], 'en zone');
  // contre-epreuve : la meme ancre, zone retiree, est corroboree par ce cue
  const r2 = copieRacine({
    transcript: 'rien de commun\n',
    manifeste: (e) => {
      e.zonesCassees = [];
    },
  });
  writeFileSync(join(r2, 'corpus', 'vtt', '1000000001.vtt'), readFileSync(pc, 'utf8'));
  egal(mesurerAncres(c, r2), ['ANCRES 1'], 'sans zone');
});
test('ancres : minute hors zone, mais les cues du temoin qui recoupent une zone ne temoignent pas', () => {
  const c = cours('[1000000001 01:02] « se remplit après chaque séance, jamais pendant »\n');
  const r = copieRacine({
    transcript: 'rien de commun\n',
    manifeste: (e) => {
      e.zonesCassees = [{ debutMs: 66000, finMs: 90000, origine: 'vimeo-fr-x-autogen' }];
    },
  });
  egal(mesurerAncres(c, r), ['ANCRES 1', 'ANCRE-NON-CORROBOREE a.md 1000000001 01:02'], 'sortie');
});
// Regle : l'independance se juge sur la substance, jamais sur le chemin ; un temoin non
// independant n'est plus ignore en silence, il rend la mesure aveugle (code 2). Deux cas anciens changent d'attendu pour ca.
const nonIndependant = (retouche, copie) => {
  const r = copieRacine({ manifeste: retouche });
  if (copie) cpSync(join(r, 'corpus', 'norm', '1000000001.cues.json'), join(r, copie));
  const a = lancer(cours('[1000000001 00:05] « il pousse puis il se repose »\n'), '--racine', r);
  return [a.status, /^FAIL-AVEUGLE temoin non independant/.test(a.stderr), a.stderr.split('\n')[0]];
};
test('ancres : un temoin qui pointe sur le fichier de reference -> FAIL-AVEUGLE', () => {
  const [rc, ok, l] = nonIndependant((e) => {
    e.pistes[0].fichier = 'corpus/norm/1000000001.cues.json';
    e.lexical = [];
  });
  egal([rc, ok], [2, true], l);
});
test('R1-M1 : copie de la reference declaree temoin vimeo sous un autre nom -> FAIL-AVEUGLE', () => {
  const copie = 'corpus/norm/1000000001.copie.cues.json';
  const [rc, ok, l] = nonIndependant((e) => {
    e.pistes[0].fichier = copie;
    e.lexical = [];
  }, copie);
  egal([rc, ok], [2, true], l);
});
test('R1-M1 : reference hors asr-local -> FAIL-AVEUGLE', () => {
  const [rc, ok, l] = nonIndependant((e) => {
    e.pistes[1].origine = 'vimeo-en-x-autogen';
  });
  egal([rc, ok], [2, true], l);
});
test('R1-M1 : temoin ou transcript dont le brut est celui de la reference -> FAIL-AVEUGLE', () => {
  const t1 = nonIndependant((e) => {
    e.pistes[0].brut = { ...e.pistes[0].brut, fichier: e.asr.fichier };
  });
  const t2 = nonIndependant((e) => {
    e.lexical[0].brut = { ...e.lexical[0].brut, fichier: e.asr.fichier };
  });
  egal([t1[0], t1[1], t2[0], t2[1]], [2, true, 2, true], `${t1[2]} | ${t2[2]}`);
});
// L'egalite d'empreinte tombait a un mot pres ; l'independance se juge aussi sur
// le recouvrement : part des 5-grammes de mots du temoin presents dans la reference, refus a partir de 0,97.
const { partRecouvrement, SEUIL_RECOUVREMENT } = await import('../verifier-citations.mjs');
const recouvert = (retoucher, { lexical = false } = {}) => {
  const copie = lexical
    ? 'corpus/sources/1000000001.txt'
    : 'corpus/norm/1000000001.copie.cues.json';
  const r = copieRacine({
    manifeste: (e) => {
      if (!lexical) e.pistes[0].fichier = copie;
    },
  });
  const ref = JSON.parse(readFileSync(join(r, 'corpus', 'norm', '1000000001.cues.json'), 'utf8'));
  const textes = retoucher(ref.cues.map((c) => c.texte));
  if (lexical) writeFileSync(join(r, copie), textes.join('\n') + '\n');
  else
    writeFileSync(
      join(r, copie),
      JSON.stringify({ ...ref, cues: ref.cues.map((c, i) => ({ ...c, texte: textes[i] })) }),
    );
  const a = lancer(cours('[1000000001 00:05] « il pousse puis il se repose »\n'), '--racine', r);
  return [
    a.status,
    /^FAIL-AVEUGLE temoin non independant \(recouvrement\)/.test(a.stderr),
    a.stderr.split('\n')[0],
  ];
};
const unMotDePlus = (t) => t.map((x, i) => (i === t.length - 1 ? `${x} fictif` : x));
const unSurDeux = (t) =>
  t.map((x, i) => (i % 2 ? 'phrase inventee pour le banc sans rapport avec la video' : x));
test('V1-M1 : partRecouvrement rend la part des 5-grammes du temoin presents dans la reference', () => {
  const ref = new Set(['a b c d e', 'b c d e f']);
  egal(
    [
      partRecouvrement('a b c d e f'.split(' '), ref),
      partRecouvrement('a b c d e z'.split(' '), ref),
      partRecouvrement(['a'], ref),
      SEUIL_RECOUVREMENT,
    ],
    [1, 0.5, 0, 0.97],
    'parts',
  );
});
test('V1-M1 : copie de la reference a un mot pres declaree temoin -> FAIL-AVEUGLE (recouvrement)', () => {
  const [rc, ok, l] = recouvert(unMotDePlus);
  egal([rc, ok], [2, true], l);
});
test('V1-M1 : transcript lexical copie de la reference a un mot pres -> FAIL-AVEUGLE (recouvrement)', () => {
  const [rc, ok, l] = recouvert(unMotDePlus, { lexical: true });
  egal([rc, ok], [2, true], l);
});
test('V1-M1 : temoin fictif a recouvrement moyen (une replique sur deux inventee) -> accepte', () => {
  const [rc, , l] = recouvert(unSurDeux);
  egal(rc, 0, l);
});
// Le recouvrement se mesure dans les deux sens ; la copie integrale de la reference suivie d'un
// remplissage invente restait sous 0,97 dans le sens temoin -> reference (et valait 1 dans l'autre sens).
const REMPLISSAGE =
  'alpha bravo charlie delta echo foxtrot golf hotel india juliett kilo lima mike november oscar ' +
  'papa quebec romeo sierra tango uniform victor whiskey xray yankee zoulou ambre basalte cobalt dolomie';
const copiePlusRemplissage = (t) =>
  t.map((x, i) => (i === t.length - 1 ? `${x} ${REMPLISSAGE}` : x));
test('V4-B3 : copie integrale de la reference plus remplissage declaree temoin -> FAIL-AVEUGLE', () => {
  const [rc, ok, l] = recouvert(copiePlusRemplissage);
  egal([rc, ok], [2, true], l);
});
test('V4-B3 : transcript lexical copie integrale plus remplissage -> FAIL-AVEUGLE', () => {
  const [rc, ok, l] = recouvert(copiePlusRemplissage, { lexical: true });
  egal([rc, ok], [2, true], l);
});
test('V1-M1 : temoin ou transcript dont le brut est sous asr/ -> FAIL-AVEUGLE', () => {
  const t1 = nonIndependant((e) => {
    e.pistes[0].brut = { ...e.pistes[0].brut, fichier: 'asr/1000000001.asr.vtt' };
  });
  const t2 = nonIndependant((e) => {
    e.lexical[0].brut = { ...e.lexical[0].brut, fichier: 'asr/1000000001.txt' };
  });
  egal([t1[0], t1[1], t2[0], t2[1]], [2, true, 2, true], `${t1[2]} | ${t2[2]}`);
});
test('R1-m3 : la racine fixture valide contre les schemas (meme juge que la porte)', () => {
  egal(
    validerSchemas(RACINE).filter((x) => x.startsWith('INVALIDE')),
    [],
    'test/citations/racine',
  );
});
test('ancres : minute dans un trou, verbatim absent, verbatim a plus de 30 s, ancre sans verbatim', () => {
  const c = tmp();
  mkdirSync(join(c, 'sous'));
  writeFileSync(
    join(c, 'a.md'),
    '[1000000001 00:40] « il pousse »\n[1000000001 00:05] « le prix explose »\n',
  );
  writeFileSync(
    join(c, 'sous', 'b.md'),
    '[1000000001 01:20] « Bonjour à tous »\n[1000000001 00:05] sans guillemets\n[1000000001 01:07] « jamais pendant »\n',
  );
  // WP4b : la derniere ancre tombe dans la zone cassee du temoin Vimeo ; seul le transcript peut
  // corroborer, et "jamais pendant" (2 mots) n'a aucun n-gramme de 5 mots : la regle du temoin
  // independant la refuse, la ou l'ancienne corroboration contre la reference l'acceptait.
  egal(
    mesurerAncres(c, RACINE),
    [
      'ANCRES 5',
      'ANCRE-NON-CORROBOREE a.md 1000000001 00:40',
      'ANCRE-NON-CORROBOREE a.md 1000000001 00:05',
      'ANCRE-NON-CORROBOREE sous/b.md 1000000001 01:20',
      'ANCRE-NON-CORROBOREE sous/b.md 1000000001 00:05',
      'ANCRE-NON-CORROBOREE sous/b.md 1000000001 01:07',
    ],
    'sortie',
  );
});
test('ancres : id absent du manifeste non corrobore ; reference declaree mais absente -> code 2', () => {
  // WP4b : la reference se lit au manifeste (--racine), plus dans un dossier --norm
  egal(
    mesurerAncres(cours('[1000000003 00:05] « il pousse »\n'), RACINE),
    ['ANCRES 1', 'ANCRE-NON-CORROBOREE a.md 1000000003 00:05'],
    'inconnu',
  );
  // le motif est lu, pas seulement le code : l'ancien outil rendait 2 aussi, par l'usage inconnu
  const r = lancer(cours('[1000000002 00:05] « il pousse »\n'), '--racine', RACINE);
  egal(
    [r.status, /^FAIL-AVEUGLE cues absents : .*absent\.cues\.json/.test(r.stderr)],
    [2, true],
    r.stderr,
  );
});
test('ancres CLI : temoin declare mais absent, racine sans manifeste -> code 2 et motif', () => {
  const r = copieRacine({
    manifeste: (e) => {
      e.pistes[0].fichier = 'corpus/vtt/absent.vtt';
    },
  });
  const a = lancer(join(F, 'cours'), '--racine', r);
  egal(
    [a.status, /^FAIL-AVEUGLE cues absents : .*absent\.vtt/.test(a.stderr)],
    [2, true],
    a.stderr,
  );
  const b = lancer(join(F, 'cours'), '--racine', tmp());
  egal([b.status, /^FAIL-AVEUGLE manifeste absent : /.test(b.stderr)], [2, true], b.stderr);
});
// Regle D3 : un temoin hors vimeo-* (ici de la meme origine que la reference) n'est plus ignore : aveugle.
test('ancres : une piste temoin qui n est pas d origine vimeo-* -> FAIL-AVEUGLE', () => {
  const [rc, ok, l] = nonIndependant((e) => {
    e.pistes[0].origine = 'asr-local';
    e.lexical = [];
  });
  egal([rc, ok], [2, true], l);
});
test('ancres : toute forme hors canon est comptee, une ligne par occurrence', () => {
  const c = cours(
    [
      '[vimeo:1000000001 00:05] « il pousse puis il se repose »',
      `[1000000001${NBSP}00:05] « il pousse puis il se repose »`,
      '[[1000000001@00:05]]',
      'Il le dit : « il pousse puis il se repose ».',
      '[1000000001] sans minute',
      `[1000000001 00:05] « il pousse puis il se repose » et [1000000001 01:07]${NBSP}«${NBSP}se remplit après chaque séance, jamais pendant${NBSP}»`,
      'Un lien [la video](https://exemple.invalid/1000000001) et un prix de 1.0850.',
      'Deux : « un » puis « deux ».',
      'Deux collees : « un » « deux ».',
      'Minute sans zero en fin de ligne [1000000001 7:5]',
      '« et sa citation a la ligne suivante » : deux occurrences, une par ligne',
      '',
    ].join('\n'),
  );
  egal(
    mesurerAncres(c, RACINE),
    [
      'ANCRES 2',
      'ANCRE-HORS-FORME a.md 1',
      'ANCRE-HORS-FORME a.md 2',
      'ANCRE-HORS-FORME a.md 3',
      'ANCRE-HORS-FORME a.md 4',
      'ANCRE-HORS-FORME a.md 5',
      'ANCRE-HORS-FORME a.md 8',
      'ANCRE-HORS-FORME a.md 8',
      'ANCRE-HORS-FORME a.md 9',
      'ANCRE-HORS-FORME a.md 9',
      'ANCRE-HORS-FORME a.md 10',
      'ANCRE-HORS-FORME a.md 11',
    ],
    'sortie',
  );
});
test('ancres CLI : <cours> --racine <contenu@>, ANCRES en premiere ligne, code 0', () => {
  const r = lancer(join(F, 'cours'), '--racine', RACINE);
  egal([r.status, lignes(r.stdout)], [0, ['ANCRES 2']], 'sortie');
});
test('ancres CLI : la forme retiree --norm rend FAIL-AVEUGLE et nomme --racine', () => {
  const r = lancer(join(F, 'cours'), '--norm', RACINE);
  egal(r.status, 2, 'code');
  // le motif propre, pas l'usage general (qui nomme aussi --racine)
  egal(
    /^FAIL-AVEUGLE forme retiree : .*forme canonique : <cours> --racine/.test(r.stderr),
    true,
    r.stderr,
  );
});
test('temoin-ancre CLI : ANCRES 3, UNE non corroboree (verbatim de la seule reference), UNE hors forme', () => {
  const r = lancer('--temoin-ancre', tmp());
  egal(
    [r.status, lignes(r.stdout)],
    [
      0,
      ['ANCRES 3', 'ANCRE-NON-CORROBOREE carte.md 1000000001 00:42', 'ANCRE-HORS-FORME carte.md 6'],
    ],
    'sortie',
  );
});

// ---- temoin et contrat
test('temoin CLI : ROUGE, code 1, et chaque defaut seme vu', () => {
  const r = lancer('--temoin');
  egal(r.status, 1, 'code');
  egal(/^ROUGE verifier-citations /.test(r.stdout), true, r.stdout);
  for (const m of [
    'piste-anglaise=true',
    'titre-non-dit=true',
    'titre-tard=true',
    'verbatim-absent=true',
    'reference-seule=true',
    'hors-forme=true',
  ])
    if (!r.stdout.includes(m)) throw new Error(`temoin sans ${m} : ${r.stdout}`);
});
test('contrat CLI : code 0 et les modes et lignes nommes', () => {
  const r = lancer('--contrat');
  egal(r.status, 0, 'code');
  for (const m of [
    '--pistes',
    '--titres',
    '--temoin-titres',
    '--racine',
    '--temoin-ancre',
    'PISTE-NON-FR',
    'ANCRE-NON-CORROBOREE',
    'ANCRE-HORS-FORME',
    'TITRE-HORS-PREMIERE-MOITIE',
  ]) {
    if (!r.stdout.includes(m)) throw new Error(`contrat sans ${m}`);
  }
});
test('usage inconnu -> code 2', () => {
  egal(lancer('--rien').status, 2, 'code');
});

let ok = 0;
const ko = [];
for (const c of cas) {
  try {
    c.fn();
    ok++;
  } catch (e) {
    ko.push(`${c.nom} : ${e.message}`);
  }
}
if (ko.length) {
  process.stdout.write(`KO ${ok}/${cas.length}\n${ko.map((k) => `  ${k}`).join('\n')}\n`);
  process.exit(1);
}
process.stdout.write(`OK ${ok}/${cas.length}\n`);
