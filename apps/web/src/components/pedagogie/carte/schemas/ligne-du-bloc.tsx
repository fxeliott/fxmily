import { Enligne, type Revoir } from '../bloc-texte';

export const INSECABLE = String.fromCharCode(0xa0);

/** A line of a block cut at its first « : »: what it names, then what it says of it ; no head without one. */
export function teteEtSuite(ligne: string): { tete: string; suite: string } {
  const i = ligne.indexOf(' : ');
  return i < 0
    ? { tete: '', suite: ligne }
    : { tete: ligne.slice(0, i), suite: ligne.slice(i + 3) };
}

/**
 * A line of the block, word for word, what it names set in weight (the colon kept on its line). `fort`: the head is one
 * piece, its number and its colon in the weight too.
 */
export function LigneDuBloc({
  ligne,
  videoId,
  onRevoir,
  fort = false,
}: {
  ligne: string;
  videoId: string | null;
  onRevoir?: Revoir | undefined;
  fort?: boolean;
}) {
  const { tete, suite } = teteEtSuite(ligne);
  return (
    <>
      {tete && fort ? (
        <>
          <strong className="fx-ligne-tete" data-fort="">
            {tete.replace(/ (?=\d+$)/, INSECABLE)}
            {INSECABLE}:
          </strong>{' '}
        </>
      ) : null}
      {tete && !fort ? (
        <>
          <strong className="fx-ligne-tete">{tete}</strong>
          {`${INSECABLE}: `}
        </>
      ) : null}
      <Enligne texte={suite} videoId={videoId} onRevoir={onRevoir} />
    </>
  );
}
