// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  CRANS,
  creerLieu,
  freiner,
  IMAGES_LUES,
  profondeur,
  viser,
  type Cadre,
  type PiecesDuLieu,
  type Reperes,
} from './salle-avant';

const cadre = (o: Partial<Cadre> = {}): Cadre => ({
  gauche: 20,
  droite: 370,
  haut: 90,
  bas: 420,
  echelle: 1,
  large: false,
  ...o,
});

describe('ou il se tient', () => {
  it('l ecran, et la porte a cote de lui, ne sortent jamais du cadre, du petit telephone au grand bureau', () => {
    for (const [
      droite,
      bas,
      large,
    ] of [
      [306, 170, false], [370, 420, false], [700, 560, false], [1370, 520, true], [2300, 800, true], [400, 380, false],
    ] as const) // prettier-ignore
      for (const p of [
        { w: 0.6, haut: 0.68 },
        { w: 0.97, haut: 0.74 },
        { w: 1, haut: 0.74 },
        { w: 0.74, haut: 0.62, porte: true as const },
      ]) {
        const c = cadre({ droite, bas, large, echelle: droite > 1300 ? 1.2 : 1 });
        const { w, cx, yb } = viser(c, p);
        const bord = p.porte ? cx + w * (0.61 + 0.17) : cx + w / 2;
        expect(cx - w / 2).toBeGreaterThanOrEqual(c.gauche - 0.5);
        expect(bord).toBeLessThanOrEqual(c.droite + 0.5);
        expect(yb - (w * 9) / 16).toBeGreaterThanOrEqual(c.haut - 0.5);
        expect(yb).toBeLessThanOrEqual(c.bas);
      }
  });

  it('chaque reponse est un pas de plus vers l ecran, quel que soit leur nombre', () => {
    for (const n of [1, 2, 4, 6]) {
      const p = Array.from({ length: n }, (_, k) => profondeur(k, n));
      expect([...p].sort((a, b) => b - a)).toEqual(p);
      expect(p[0]).toBe(0.98);
      expect(p.at(-1)!).toBeGreaterThan(0.3);
    }
  });
});

describe('le frein', () => {
  const images = (ms: number, n = IMAGES_LUES) => Array.from({ length: n }, () => ms);
  it('rien ne se decide avant assez d images, ni sur une image lente isolee', () => {
    expect(freiner(images(200, IMAGES_LUES - 1), 0)).toBe(0);
    expect(freiner([...images(16, IMAGES_LUES - 1), 900], 0)).toBe(0);
  });
  it('lent : un cran de moins a chaque lecture, jusqu a rendre la carte', () => {
    expect(freiner(images(60), 0)).toBe(1);
    expect(freiner(images(60), CRANS.length - 1)).toBe(CRANS.length);
    expect(freiner(images(33), 2)).toBe(2);
  });
});

/** A graphics card that says what is asked of it. */
function carte(toile: HTMLCanvasElement) {
  const dit = { images: 0, perdue: false };
  const gl = new Proxy(
    {
      drawArrays: () => dit.images++,
      isContextLost: () => dit.perdue,
      getExtension: (n: string) =>
        n === 'WEBGL_lose_context' ? { loseContext: () => (dit.perdue = true) } : null,
      getProgramParameter: () => true,
      createShader: () => ({}),
    } as Record<string, unknown>,
    { get: (o, k: string) => o[k] ?? (() => ({})) },
  );
  toile.getContext = (() => gl) as never;
  return dit;
}

describe('la salle vivante', () => {
  let maintenant = 0;
  let file: ((t: number) => void)[] = [];
  const passe = (ms: number, pas = 16) => {
    for (let i = 0; i < ms; i += pas) {
      maintenant += pas;
      const l = file;
      file = [];
      for (const f of l) f(maintenant);
    }
  };
  beforeEach(() => {
    [maintenant, file] = [0, []];
    vi.stubGlobal('requestAnimationFrame', (f: (t: number) => void) => file.push(f));
    vi.stubGlobal('cancelAnimationFrame', () => (file = []));
  });
  afterEach(() => vi.unstubAllGlobals());

  const monter = ({ calme = false, sans = false }: { calme?: boolean; sans?: boolean } = {}) => {
    const racine = document.createElement('div');
    racine.innerHTML =
      '<canvas></canvas><b class="secours"></b><b class="cadre"></b><b class="face"></b><b class="seuil"></b><b class="minute"></b><b class="graine"></b>';
    Object.defineProperties(racine, { clientWidth: { value: 390 }, clientHeight: { value: 844 } });
    const la = <T extends Element>(s: string) => racine.querySelector<T>(s) as T;
    const cadre = la<HTMLElement>('.cadre');
    cadre.getBoundingClientRect = () => ({ left: 20, right: 370, top: 90, bottom: 420 }) as DOMRect;
    const pieces: PiecesDuLieu = {
      racine,
      toile: la('canvas'),
      secours: la('.secours'),
      cadre,
      face: la('.face'),
      seuil: la('.seuil'),
      minute: la('.minute'),
      graine: la('.graine'),
    };
    const dit = sans ? null : carte(pieces.toile);
    if (sans) pieces.toile.getContext = (() => null) as never;
    const reperes: Reperes = new Map();
    const options = { calme: () => calme, clair: () => false, reperes, coupe: 0, saut: [0, 0] };
    return { pieces, dit, reperes, lieu: creerLieu(pieces, options as never), racine };
  };

  it('au repos, plus une seule image n est demandee', () => {
    const { lieu, dit } = monter();
    lieu.joue('avant');
    passe(6000);
    const faites = dit!.images;
    expect(faites).toBeGreaterThan(10);
    expect(file).toHaveLength(0);
    passe(5000);
    expect(dit!.images).toBe(faites);
  });

  it('sa reponse vole, se pose, et n est gardee qu une fois partie ; la suite attend qu elle se pose', async () => {
    const { lieu, reperes } = monter();
    lieu.joue('avant');
    passe(2000);
    const pose = vi.fn();
    void lieu.depose(0, { ecart: -1, total: 4 }, [100, 700]).then(pose);
    passe(500);
    await Promise.resolve();
    expect(pose).not.toHaveBeenCalled();
    passe(900);
    await Promise.resolve();
    expect(pose).toHaveBeenCalledTimes(1);
    expect([...reperes.keys()]).toEqual([0]);
  });

  it('la salle quittee pendant le vol : la reponse n attend pas une lumiere qui ne viendra plus', async () => {
    const { lieu, dit } = monter();
    lieu.joue('avant');
    passe(500);
    const pose = vi.fn();
    void lieu.depose(0, { ecart: 0, total: 4 }, [100, 700]).then(pose);
    lieu.fini();
    void lieu.depose(1, { ecart: 0, total: 4 }, [100, 700]).then(pose);
    await Promise.resolve();
    await Promise.resolve();
    expect(pose).toHaveBeenCalledTimes(2);
    // The card is given back at once.
    expect(dit!.perdue).toBe(true);
  });

  it('sans carte graphique, ou la carte perdue : la salle simple, les memes gestes', async () => {
    const { lieu, racine } = monter({ sans: true });
    expect(racine.dataset['carte']).toBe('sans');
    lieu.joue('question');
    passe(3000);
    expect(racine.querySelector<HTMLElement>('.secours')!.style.getPropertyValue('--p')).toBe(
      '1.0000',
    );
    const autre = monter();
    autre.lieu.joue('avant');
    passe(200);
    expect(autre.racine.dataset['carte']).toBeUndefined();
    autre.pieces.toile.dispatchEvent(new Event('webglcontextlost', { cancelable: true }));
    passe(200);
    expect(autre.racine.dataset['carte']).toBe('sans');
  });

  it('une seconde salle sur la meme racine ne garde rien de ce que la premiere a dit de la carte', () => {
    const { lieu, racine, pieces, reperes } = monter({ sans: true });
    lieu.fini();
    racine.dataset['cran'] = String(CRANS.length);
    carte(pieces.toile);
    const options = { calme: () => false, clair: () => false, reperes, coupe: 0, saut: [0, 0] };
    creerLieu(pieces, options as never);
    expect([racine.dataset['carte'], racine.dataset['cran']]).toEqual([undefined, undefined]);
  });

  it('un appareil lent : moins de pixels, puis la carte est rendue', () => {
    const { lieu, racine, dit } = monter();
    for (let i = 0; i < 12; i++) {
      lieu.joue(i % 2 ? 'avant' : 'ecran');
      passe(2400, 80);
    }
    expect(racine.dataset['cran']).toBe(String(CRANS.length));
    expect([racine.dataset['carte'], dit!.perdue]).toEqual(['sans', true]);
  });

  it('mouvement reduit : tout est a sa place des l image suivante, la certitude garde son temps', () => {
    const { lieu, pieces } = monter({ calme: true });
    lieu.joue('ecran', { part: 0.4 });
    passe(48);
    const place = pieces.face.style.transform;
    passe(3000);
    expect(pieces.face.style.transform).toBe(place);
    const fin = vi.fn();
    lieu.apres(1000, fin, 'envoi');
    passe(800);
    expect(fin).not.toHaveBeenCalled();
    passe(300);
    expect(fin).toHaveBeenCalledTimes(1);
  });

  it('la lumiere reprise a temps : ce qui allait partir ne part pas', () => {
    const { lieu } = monter();
    lieu.joue('sure');
    passe(1200);
    const envoi = vi.fn();
    lieu.apres(1050, envoi, 'envoi');
    passe(900);
    lieu.oublie('envoi');
    passe(3000);
    expect(envoi).not.toHaveBeenCalled();
  });
});
