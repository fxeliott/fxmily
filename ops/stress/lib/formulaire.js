// The two buttons of « Avant de commencer » are server forms that work before any script (choix-du-suivi.tsx): each
// button sits in its own <form action={choisirSuiviAction.bind(...)}>, whose hidden fields carry the action and its
// bound choice and keys, minted at render. k6 sends them back as a browser without script would: no captured
// Next-Action, nothing that changes with the build.
import { parseHTML } from 'k6/html';

/**
 * The hidden fields, in document order, of the one form whose button carries `data-choix-suivi="<choix>"`, or null
 * when there is not exactly one such button, no form around it, or no hidden field (the run then fails its check).
 */
export function champsDuChoix(html, choix) {
  const bouton = parseHTML(html).find(`button[data-choix-suivi="${choix}"]`);
  if (bouton.size() !== 1) return null;
  const form = bouton.closest('form');
  if (form.size() !== 1) return null;
  const champs = form
    .find('input[type="hidden"]')
    .toArray()
    .map((s) => [s.attr('name'), s.attr('value') || '']);
  if (!champs.length || champs.some(([nom]) => typeof nom !== 'string' || !nom.length)) return null;
  return champs;
}
