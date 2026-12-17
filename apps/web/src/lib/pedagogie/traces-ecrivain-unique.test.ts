import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

/**
 * One writer of the traces of reading: `noterTrace` takes a member's id, so neither it nor any write of the
 * table may sit in a 'use server' file, where every export becomes an action any page can call with any id. Scanned
 * from the working directory of the suite (`apps/web`): every source file under `src`, except the tests, their
 * helpers (`src/test`) and the generated Prisma client. A file is a server file when one of its lines is the
 * directive alone, at its head or inside a function (an inline action exposes as much). The first test proves the
 * scan sees the formation actions, so a wrong root fails instead of passing on nothing.
 */
const SERVEUR = /^\s*['"]use server['"];?\s*$/m;
const ECRITURE = /\blearningTrace\s*\.\s*(?:create|upsert|update)\w*\s*\(/;
const ECRIVAIN = /\bnoterTrace\b|noter-trace/;
const SEUL_ECRIVAIN = path.join('src', 'lib', 'pedagogie', 'noter-trace.ts');
/** The writer of how he answered: its rows are traces too, under the same lock and consent. */
const ECRIVAIN_DU_DEROULE = path.join('src', 'lib', 'pedagogie', 'noter-deroule.ts');
const HORS_BALAYAGE = new Set(['node_modules', 'generated', 'test']);

function fichiers(dossier: string): string[] {
  return readdirSync(dossier, { withFileTypes: true }).flatMap((e) => {
    const chemin = path.join(dossier, e.name);
    if (e.isDirectory()) return HORS_BALAYAGE.has(e.name) ? [] : fichiers(chemin);
    return /\.tsx?$/.test(e.name) && !/\.test(-aide)?\.tsx?$/.test(e.name) ? [chemin] : [];
  });
}

const sources = fichiers(path.resolve(process.cwd(), 'src')).map((f) => ({
  chemin: path.relative(process.cwd(), f),
  texte: readFileSync(f, 'utf8'),
}));
const serveur = sources.filter((s) => SERVEUR.test(s.texte));
/** A server file that writes a trace, or reaches the writer, exposes it. */
const expose = (texte: string) => ECRITURE.test(texte) || ECRIVAIN.test(texte);

/**
 * Why the writes of a writer are unsafe (none: safe). Each write of the table goes through the client of a
 * transaction which first takes the member's lock (`verrouillerSuivi`, the one of noter-trace.ts, never a lock of its
 * own), then reads his consent and returns on a refusal (never consented is a refusal), in this order: a trace in
 * flight while he withdraws his consent in another tab is either erased by the withdrawal or reads it.
 */
const VERROU = 'verrouillerSuivi(tx, userId)';
const ACCORD = 'tx.formationPreference.findUnique(';
const REFUS = "suiviRefuse ?? SUIVI_REFUSE_PAR_DEFAUT) return 'suivi-refuse'";
function defautsDEcriture(chemin: string, texte: string): string[] {
  const defauts: string[] = [];
  if (!/^import 'server-only';$/m.test(texte)) defauts.push('sans server-only');
  if (chemin !== SEUL_ECRIVAIN) {
    if (
      !/import \{[^}]*\bverrouillerSuivi\b[^}]*\} from '@\/lib\/pedagogie\/noter-trace';/.test(
        texte,
      )
    )
      defauts.push('un verrou qui ne vient pas de noter-trace.ts');
    if (/function verrouillerSuivi\b|verrouillerSuivi\s*=/.test(texte))
      defauts.push('un verrou a lui');
  }
  for (const m of texte.matchAll(new RegExp(ECRITURE.source, 'g'))) {
    const ici = m.index ?? 0;
    const avant = texte.slice(0, ici);
    const debut = avant.lastIndexOf('$transaction(');
    const corps = debut < 0 ? '' : avant.slice(debut);
    const [verrou, accord, refus] = [VERROU, ACCORD, REFUS].map((t) => corps.indexOf(t));
    if (!/\btx\s*\.\s*$/.test(avant))
      defauts.push(`ecriture hors du client de la transaction (${ici})`);
    if (verrou! < 0 || accord! < verrou! || refus! < accord!)
      defauts.push(`ecriture sans le verrou puis l accord lu, dans sa transaction (${ici})`);
  }
  return defauts;
}

describe('un seul ecrivain des traces, jamais dans un fichier use server', () => {
  it('le balayage voit les actions de la formation comme un fichier use server', () => {
    expect(serveur.some((s) => s.chemin.endsWith(path.join('formation', 'actions.ts')))).toBe(true);
  });

  it('temoin : une ecriture ou un appel de l ecrivain glisse dans un fichier use server est vu', () => {
    const glisse = `'use server';\n\nexport async function x() {\n  await db.learningTrace.create({ data: {} });\n}\n`;
    const parTransaction = `"use server"\nconst f = (tx: T) => tx.learningTrace\n  .createMany({ data: [] });\n`;
    const parLEcrivain = `'use server';\nexport async function y(c: unknown) {\n  return noterTrace('u', c);\n}\n`;
    const enLigne = `export async function z() {\n  'use server';\n  await db.learningTrace.upsert({});\n}\n`;
    for (const texte of [glisse, parTransaction, parLEcrivain, enLigne]) {
      expect(SERVEUR.test(texte) && expose(texte)).toBe(true);
    }
    // A read of the table is no write, and a file without the directive is no server file.
    expect(expose(`'use server';\nawait db.learningTrace.count({});\n`)).toBe(false);
    expect(SERVEUR.test(`const t = "it says 'use server' in a sentence";\n`)).toBe(false);
  });

  it('aucun fichier use server n ecrit une trace ni n atteint noterTrace', () => {
    expect(serveur.filter((s) => expose(s.texte)).map((s) => s.chemin)).toEqual([]);
  });

  it('seuls noter-trace.ts et noter-deroule.ts ecrivent dans learningTrace, et chacun porte server-only', () => {
    const ecrivains = sources.filter((s) => ECRITURE.test(s.texte));
    expect(ecrivains.map((s) => s.chemin).sort()).toEqual(
      [ECRIVAIN_DU_DEROULE, SEUL_ECRIVAIN].sort(),
    );
    for (const e of ecrivains) expect(e.texte).toMatch(/^import 'server-only';$/m);
  });

  it('chaque ecriture d une trace passe par sa transaction, apres le verrou du suivi de noter-trace.ts puis l accord lu', () => {
    const ecrivains = sources.filter((s) => ECRITURE.test(s.texte));
    expect(ecrivains.length).toBeGreaterThan(0);
    expect(
      ecrivains.flatMap((s) =>
        defautsDEcriture(s.chemin, s.texte).map((d) => `${s.chemin} : ${d}`),
      ),
    ).toEqual([]);
  });

  it('temoin : une ecriture sans verrou, avant lui, hors du client de la transaction ou sous un verrou a lui est vue', () => {
    const lignes = [
      "import 'server-only';",
      "import { verrouillerSuivi } from '@/lib/pedagogie/noter-trace';",
      'await db.$transaction(async (tx) => {',
      '  await verrouillerSuivi(tx, userId);',
      '  const preference = await tx.formationPreference.findUnique({ where: { userId } });',
      "  if (preference?.suiviRefuse ?? SUIVI_REFUSE_PAR_DEFAUT) return 'suivi-refuse';",
      '  await tx.learningTrace.createMany({ data });',
      '});',
    ];
    const ailleurs = path.join('src', 'lib', 'pedagogie', 'x.ts');
    const sans = (i: number) => lignes.filter((_, j) => j !== i).join('\n');
    const bon = lignes.join('\n');
    expect(defautsDEcriture(ailleurs, bon)).toEqual([]);
    const variantes = [
      sans(0),
      sans(3),
      sans(5),
      [...lignes.slice(0, 3), lignes[4], lignes[3], ...lignes.slice(5)].join('\n'),
      bon.replace('tx.learningTrace', 'db.learningTrace'),
      bon.replace('db.$transaction(', '('),
      bon.replace(lignes[1]!, 'async function verrouillerSuivi() {}'),
    ];
    for (const v of variantes) {
      expect(v).not.toBe(bon);
      expect(defautsDEcriture(ailleurs, v)).not.toEqual([]);
    }
  });
});
