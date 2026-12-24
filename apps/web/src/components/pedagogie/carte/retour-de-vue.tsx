/**
 * A step back through the history between two documents of the formation takes the way forward mirrored: before the first frame of the new document, `pagereveal` gives its transition,
 * and a `traverse` navigation names it `retour` (formation.css then sends the card read to the right and brings the
 * one before back from the left). Any other navigation keeps the forward slide. Without the Navigation API, without
 * view transition types or without any transition, the script does nothing (the step back plays the forward slide).
 * A slide the browser gives up (a page left before its first frame, a tab behind) is no fault of the page: the refused
 * promise belongs to the browser, no script can hold it, and it would reach the error report at every card. It stops here,
 * and only it: any other refusal goes on.
 *
 * An inline script, read while the page is parsed, first in the formation's layout: an effect would run after
 * `pagereveal` has fired, and a script at the end of the card was read after a first paint once in five films.
 */
export const SCRIPT_RETOUR = `addEventListener('pagereveal', function (e) {
  var vue = e.viewTransition;
  var activation = typeof navigation === 'undefined' ? null : navigation.activation;
  if (vue && vue.types && activation && activation.navigationType === 'traverse') vue.types.add('retour');
});
addEventListener('unhandledrejection', function (e) {
  if (!e.reason || !/^Transition was |view ?transition/i.test(e.reason.message)) return;
  e.preventDefault();
  e.stopImmediatePropagation();
});`;

export function RetourDeVue() {
  return <script dangerouslySetInnerHTML={{ __html: SCRIPT_RETOUR }} />;
}
