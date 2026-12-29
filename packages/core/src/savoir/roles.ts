/**
 * Quel nombre est donné comme maximum, minimum ou valeur typique ? Des règles seules : la page dit « 3.0 3.3 3.6 V »,
 * la réponse ne peut pas dire « 3,3 V au maximum ».
 */
import { valeursDansTexte, type ValeurSavoir } from './valeurs.js';
import { sansAccents } from './verification.js';

export type Role = NonNullable<ValeurSavoir['rang']>;

const ROLES = /(?<![a-z])(?:(max(?:i|imum|imale?s?|imaux)?|au plus|limites? (?:hautes?|superieures?))|(min(?:i|imum|imale?s?|imaux)?|au moins|limites? (?:basses?|inferieures?))|(typ|typiques?|typical|nominale?s?))(?![a-z])/g;

/** Ce que la question demande : un maximum, un minimum, ou rien de tel. */
export function roleDemande(question: string): Role | null {
  const t = sansAccents(question);
  const dit = [...t.matchAll(ROLES)][0];
  if (dit) return dit[1] ? 'maxi' : dit[2] ? 'mini' : 'typique';
  return /(?<![a-z])(?:supporte|depasser)/.test(t) ? 'maxi' : null;
}

interface Placee {
  valeur: ValeurSavoir;
  debut: number;
  fin: number;
}

/** Les valeurs d'un texte, dans l'ordre où elles sont écrites. */
function valeursPlacees(texte: string): Placee[] {
  const valeurs = valeursDansTexte(texte);
  const nombre = (ecrit: string): number => Number(ecrit.replace(',', '.'));
  return [...texte.matchAll(/(?<![\p{L}\d.,])[FfRr]?\d+(?:[.,]\d+)?/gu)].flatMap((m) => {
    const valeur = valeurs.find((one) => {
      const ecrit = /\d+(?:,\d+)?/.exec(one.affichage)?.[0];
      return ecrit !== undefined && nombre(ecrit) === nombre(m[0].replace(/^[a-z]/i, ''));
    });
    const unite = /^\s?[^\s\d,;.()]+/.exec(texte.slice(m.index + m[0].length))?.[0] ?? '';
    // « 3,0 à 3,6 V » : « à » n'est pas une unité.
    const suite = /^\s?(?:à|a|et|au|ou|-|–)$/.test(unite) ? '' : unite;
    return valeur ? [{ valeur, debut: m.index, fin: m.index + m[0].length + suite.length }] : [];
  });
}

/** « 3,3 V typique, 3,6 V maximum » : chaque mot et sa valeur. Celle juste devant le mot d'abord, sinon la suivante, sinon la précédente. */
export function rolesDits(texte: string): { role: Role; valeur: ValeurSavoir }[] {
  // Même longueur que le texte : les places restent justes.
  const plie = [...texte].map((c) => (sansAccents(c).length === c.length ? sansAccents(c) : ' '.repeat(c.length))).join('');
  const placees = valeursPlacees(texte);
  return [...plie.matchAll(ROLES)].flatMap((m) => {
    const role: Role = m[1] ? 'maxi' : m[2] ? 'mini' : 'typique';
    const fin = m.index + m[0].length;
    const avant = placees.filter((one) => one.fin <= m.index);
    const collee = avant.find((one) => /^\s*\(?(?:(?:au|en|a la|comme|valeur) )?$/.test(plie.slice(one.fin, m.index)));
    // Pas au-delà de la phrase.
    const apres = placees.find((one) => one.debut >= fin && !/[.!?;\n]\s/.test(plie.slice(fin, one.debut)));
    const valeur = (collee ?? apres ?? avant.at(-1))?.valeur;
    return valeur ? [{ role, valeur }] : [];
  });
}

/**
 * La valeur de la réponse qui répond à la question : celle dite « maximum » si c'est un maximum qui est demandé,
 * sinon la première écrite qui convient.
 */
export function valeurDemandee(question: string, reponse: string, convient: (valeur: ValeurSavoir) => boolean): ValeurSavoir | undefined {
  const role = roleDemande(question);
  const dite = role && rolesDits(reponse).find((one) => one.role === role && convient(one.valeur));
  if (dite) return dite.valeur;
  const [une, deux] = valeursPlacees(reponse).map((one) => one.valeur).filter(convient);
  // « De 3,0 à 3,6 V » : la plage dit les deux bouts.
  if (role === 'maxi' && une && deux && une.nombre !== undefined && deux.nombre !== undefined && deux.nombre > une.nombre && /^\D*(?:de|entre)\s+\d+(?:[.,]\d+)?[^\d,;.()]*\d/iu.test(reponse)) return deux;
  return une;
}
