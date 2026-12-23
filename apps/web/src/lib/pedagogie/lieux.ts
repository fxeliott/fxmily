import { bornesDe, champDe, lireGraphique, type GraphiqueServi } from './graphique';
import { nomDuLieu } from './phrases';

/** A candle, in shares of the field: its middle, half its body, its top, its foot. */
export interface BougieDuChamp {
  readonly x: number;
  readonly demi: number;
  readonly haut: number;
  readonly bas: number;
}
/** A place of the chart that is an answer: its name as he reads it, where it stands in shares of the field. */
export interface LieuDuGraphique {
  readonly nom: string;
  readonly y: number;
  /** A candle stands somewhere ; a level crosses the whole field (null). */
  readonly x: number | null;
  /** For a candle, all of them and its own rank among them, from 0: its name covers none. */
  readonly parmi?: { readonly rang: number; readonly bougies: readonly BougieDuChamp[] };
}

/**
 * The answers of a question that are places of its chart (three stops, three candles), in the order of its options ; null
 * as soon as one of them is not: then he answers in words. Read from the marks of the chart alone, nothing to write in the
 * bank. Pure.
 */
export function lieuxDe(
  servi: GraphiqueServi | undefined,
  options: readonly string[],
): readonly LieuDuGraphique[] | null {
  if (!servi) return null;
  const { graphique: g } = lireGraphique(servi.attributs, servi.texte, true);
  if (!g) return null;
  const { x, y, demi } = champDe(g);
  const bougies = g.bougies.map(([, haut, bas], i) => ({ x: x(i + 1), demi, haut: y(haut), bas: y(bas) })); // prettier-ignore
  const lieux = options.flatMap((option): LieuDuGraphique[] => {
    const cherche = nomDuLieu(option);
    const nom = option.replace(/^(?:Le|La)\s+/, '').replace(/\.$/, '');
    for (const r of g.reperes) {
      if (r.sorte === 'trait' && r.mot && nomDuLieu(r.mot) === cherche)
        return [{ nom, y: y(r.prix), x: null }];
      if (r.sorte === 'bougie' && r.de === r.a && `bougie ${nomDuLieu(r.mot)}` === cherche) {
        const { bas } = bornesDe(g, r.de, r.a);
        return [{ nom: r.mot, y: y(bas), x: x(r.de), parmi: { rang: r.de - 1, bougies } }];
      }
    }
    return [];
  });
  return options.length > 1 && lieux.length === options.length ? lieux : null;
}
