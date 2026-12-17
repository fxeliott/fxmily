// lib/schema.mjs : validateur JSON Schema maison des derives de la phase 02 (pedagogie Fxmily v3).
// contrat : REGLES §14, section Generateurs
// Sous-ensemble FERME : type, required, properties, additionalProperties, enum, items, minLength, maxLength,
// pattern, minimum, if/then/else (le if toujours avec un then ou un else, jamais seul) ;
// plus les annotations sans effet ($schema, $id, $comment, title, description, examples, default).
// Tout autre mot-cle rend le schema CASSE (jamais ignore en silence : un mot-cle ignore est une regle qui ment en vert).
// Aucune dependance npm, aucun reseau.

export const MOTS_CLES = [
  'type',
  'required',
  'properties',
  'additionalProperties',
  'enum',
  'items',
  'minLength',
  'maxLength',
  'pattern',
  'minimum',
  'if',
  'then',
  'else',
];
export const ANNOTATIONS = [
  '$schema',
  '$id',
  '$comment',
  'title',
  'description',
  'examples',
  'default',
];
export const TYPES = ['object', 'array', 'string', 'integer', 'number', 'boolean', 'null'];

/** Schema hors du sous-ensemble ou mal forme : la mesure est impossible (FAIL-AVEUGLE cote outil). */
export class SchemaCasse extends Error {}

export function typeDe(v) {
  if (v === null) return 'null';
  if (Array.isArray(v)) return 'array';
  if (typeof v === 'number') return Number.isInteger(v) ? 'integer' : 'number';
  return typeof v;
}
const accepte = (t, v) => {
  const r = typeDe(v);
  return t === r || (t === 'number' && r === 'integer');
};
const longueur = (s) => [...s].length; // points de code, comme JSON Schema
const entierPositif = (n) => Number.isInteger(n) && n >= 0;

/** Leve SchemaCasse si le schema sort du sous-ensemble ; sinon ne rend rien. */
export function verifierSchema(s, chemin = '#') {
  if (typeof s === 'boolean') return;
  if (!s || typeof s !== 'object' || Array.isArray(s))
    throw new SchemaCasse(`${chemin} n'est pas un schema`);
  for (const k of Object.keys(s)) {
    if (!MOTS_CLES.includes(k) && !ANNOTATIONS.includes(k))
      throw new SchemaCasse(`${chemin} mot-cle hors sous-ensemble : ${k}`);
  }
  if ('type' in s) {
    const t = Array.isArray(s.type) ? s.type : [s.type];
    if (!t.length || t.some((x) => !TYPES.includes(x)))
      throw new SchemaCasse(`${chemin}/type invalide`);
  }
  if (
    'required' in s &&
    (!Array.isArray(s.required) || s.required.some((x) => typeof x !== 'string'))
  ) {
    throw new SchemaCasse(`${chemin}/required invalide`);
  }
  if ('properties' in s) {
    if (!s.properties || typeof s.properties !== 'object' || Array.isArray(s.properties))
      throw new SchemaCasse(`${chemin}/properties invalide`);
    for (const [k, sous] of Object.entries(s.properties))
      verifierSchema(sous, `${chemin}/properties/${k}`);
  }
  if ('additionalProperties' in s)
    verifierSchema(s.additionalProperties, `${chemin}/additionalProperties`);
  if ('items' in s) {
    if (Array.isArray(s.items))
      throw new SchemaCasse(`${chemin}/items en tuple hors sous-ensemble`);
    verifierSchema(s.items, `${chemin}/items`);
  }
  if ('enum' in s && (!Array.isArray(s.enum) || !s.enum.length))
    throw new SchemaCasse(`${chemin}/enum invalide`);
  for (const k of ['minLength', 'maxLength'])
    if (k in s && !entierPositif(s[k])) throw new SchemaCasse(`${chemin}/${k} invalide`);
  if ('minimum' in s && typeof s.minimum !== 'number')
    throw new SchemaCasse(`${chemin}/minimum invalide`);
  if ('pattern' in s) {
    if (typeof s.pattern !== 'string') throw new SchemaCasse(`${chemin}/pattern invalide`);
    try {
      new RegExp(s.pattern, 'u');
    } catch (e) {
      throw new SchemaCasse(`${chemin}/pattern illisible : ${e.message}`);
    }
  }
  // Un then ou un else sans if, ou un if sans branche, serait une regle ignoree en silence : refus.
  const cond = ['if', 'then', 'else'].filter((k) => k in s);
  if (cond.length && (!('if' in s) || cond.length === 1))
    throw new SchemaCasse(`${chemin} if/then/else incomplet : ${cond.join(',')}`);
  for (const k of cond) verifierSchema(s[k], `${chemin}/${k}`);
}

const egal = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** Rend la liste des erreurs `<pointeur> <motif>` (vide = valide). Le schema doit avoir passe verifierSchema. */
export function valider(s, v, chemin = '$', erreurs = []) {
  if (s === true) return erreurs;
  if (s === false) {
    erreurs.push(`${chemin} interdit`);
    return erreurs;
  }
  if ('type' in s) {
    const t = Array.isArray(s.type) ? s.type : [s.type];
    if (!t.some((x) => accepte(x, v))) {
      erreurs.push(`${chemin} type ${t.join('|')} attendu, ${typeDe(v)} lu`);
      return erreurs; // les autres mots-cles n'ont pas de sens sur un type faux
    }
  }
  if ('enum' in s && !s.enum.some((x) => egal(x, v))) erreurs.push(`${chemin} hors enum`);
  if (typeof v === 'string') {
    if ('minLength' in s && longueur(v) < s.minLength)
      erreurs.push(`${chemin} minLength ${s.minLength}`);
    if ('maxLength' in s && longueur(v) > s.maxLength)
      erreurs.push(`${chemin} maxLength ${s.maxLength}`);
    if ('pattern' in s && !new RegExp(s.pattern, 'u').test(v))
      erreurs.push(`${chemin} pattern ${s.pattern}`);
  }
  if (typeof v === 'number' && 'minimum' in s && v < s.minimum)
    erreurs.push(`${chemin} minimum ${s.minimum}`);
  if (Array.isArray(v) && 'items' in s)
    v.forEach((x, i) => valider(s.items, x, `${chemin}[${i}]`, erreurs));
  if (typeDe(v) === 'object') {
    for (const k of s.required || [])
      if (!Object.prototype.hasOwnProperty.call(v, k)) erreurs.push(`${chemin}.${k} requis`);
    const props = s.properties || {};
    for (const [k, x] of Object.entries(v)) {
      if (Object.prototype.hasOwnProperty.call(props, k))
        valider(props[k], x, `${chemin}.${k}`, erreurs);
      else if ('additionalProperties' in s)
        valider(s.additionalProperties, x, `${chemin}.${k}`, erreurs);
    }
  }
  if ('if' in s) {
    const branche = valider(s.if, v, chemin, []).length === 0 ? s.then : s.else;
    if (branche !== undefined) valider(branche, v, chemin, erreurs);
  }
  return erreurs;
}

/** Verifie le schema puis valide le document ; leve SchemaCasse si le schema sort du sous-ensemble. */
export function validerDocument(schema, doc) {
  verifierSchema(schema);
  return valider(schema, doc);
}
