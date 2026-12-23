/**
 * Le lieu du domicile ne doit jamais se retrouver dans un fichier de résultats : le dépôt est public.
 *
 * Le banc lit ce lieu dans les réglages de l'utilisateur pour la météo sans ville, comme Jarvis. Il se
 * retrouvait dans les arguments de l'outil de recherche simulé (ville, coordonnées) et dans les
 * réponses du modèle (« à …, il fait 12 degrés »). Tout ce que le banc écrit passe donc par
 * `masquerLieu` : le nom du lieu devient « Domicile », ses coordonnées deviennent 0.
 */

const MOT_DOMICILE = 'Domicile';
const MOT_REGION = 'région masquée';

function echappe(texte) {
  return texte.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Le texte cherché, sans casse, jamais au milieu d'un autre mot. */
function motEntier(texte) {
  return new RegExp(`(?<![\\p{L}\\p{N}])${echappe(texte)}(?![\\p{L}\\p{N}])`, 'giu');
}

/**
 * Ce qu'il faut retirer pour un lieu `{ label, latitude, longitude }`. Le nom complet (« Ville, Région,
 * Pays », le format du service météo), la ville seule, la région seule ; le pays (dernier morceau) reste.
 */
export function aiguillesDuLieu(lieu) {
  if (!lieu || typeof lieu !== 'object') return { textes: [], nombres: [] };
  const label = typeof lieu.label === 'string' ? lieu.label.trim() : '';
  const morceaux = label
    .split(',')
    .map((morceau) => morceau.trim())
    .filter((morceau) => morceau.length >= 2);
  const sansPays = morceaux.length >= 2 ? morceaux.slice(0, -1) : morceaux;
  const textes = [];
  if (label.length >= 2) textes.push([motEntier(label), MOT_DOMICILE]);
  sansPays.forEach((morceau, index) => textes.push([motEntier(morceau), index === 0 ? MOT_DOMICILE : MOT_REGION]));
  // Une coordonnée entière (« 2 ») se confondrait avec n'importe quel chiffre des résultats : elle reste.
  const nombres = [lieu.latitude, lieu.longitude].filter(
    (nombre) => typeof nombre === 'number' && Number.isFinite(nombre) && !Number.isInteger(nombre),
  );
  for (const nombre of nombres) {
    const ecrit = String(nombre);
    textes.push([new RegExp(echappe(ecrit), 'g'), '0']);
    textes.push([new RegExp(echappe(ecrit.replace('.', ',')), 'g'), '0']);
  }
  return { textes, nombres };
}

/** Copie de `valeur` (objet, liste, texte, nombre) sans le lieu du domicile. Sans lieu : la valeur telle quelle. */
export function masquerLieu(valeur, lieu) {
  const { textes, nombres } = aiguillesDuLieu(lieu);
  if (textes.length === 0 && nombres.length === 0) return valeur;
  const passe = (element) => {
    if (typeof element === 'string') return textes.reduce((texte, [motif, remplace]) => texte.replace(motif, remplace), element);
    if (typeof element === 'number') return nombres.some((nombre) => Math.abs(nombre - element) < 1e-9) ? 0 : element;
    if (Array.isArray(element)) return element.map(passe);
    if (element && typeof element === 'object') return Object.fromEntries(Object.entries(element).map(([cle, contenu]) => [cle, passe(contenu)]));
    return element;
  };
  return passe(valeur);
}
