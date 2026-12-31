/**
 * Le formulaire d'une prise, contrôlé avant que quoi que ce soit ne soit lancé (carte 15g).
 * Rien ne s'installe ni ne se met à jour par ici : version exacte, et lanceurs hors ligne.
 */
import { motsDuNom } from './outils.js';
import type { FormulairePrise } from './types.js';

/** Un nom de tous les jours prendrait des phrases qui ne parlent pas du logiciel. */
const NOMS_REFUSES = new Set([
  'jarvis', 'atelier', 'imprimante', 'spotify', 'google', 'gmail', 'vx', 'pc', 'ordinateur', 'maison', 'musique', 'photo', 'photos', 'image', 'images', 'fichier', 'fichiers', 'internet', 'web',
  'agenda', 'liste', 'listes', 'note', 'notes', 'memoire', 'code', 'bureau', 'dossier', 'telephone', 'salon', 'chambre', 'cuisine', 'logiciel', 'logiciels', 'le', 'la', 'les', 'un', 'une', 'mon', 'ma',
]);

/** L'identifiant tiré du nom : « Free CAD » → `freecad`. Sans séparateur : il se compare à la phrase sans ses espaces. */
export const idDePrise = (nom: string): string => motsDuNom(nom.replace(/([\p{Ll}\d])(\p{Lu})/gu, (_tout, a: string, b: string) => `${a}${b.toLowerCase()}`)).join('').slice(0, 20);

const INTERPRETES = /^(?:cmd|command|powershell|pwsh|bash|sh|zsh|dash|wsl|wscript|cscript|mshta|rundll32|regsvr32|start|sudo|runas)$/u;
/** Ils vont chercher un paquet à chaque lancement, sans qu'on sache lui imposer une version hors ligne. */
const TELECHARGEURS = /^(?:npm|pnpm|pnpx|yarn|bunx?|pipx?|docker|podman|deno|curl|wget|winget|choco|scoop)$/u;

/** « C:\\Outils\\uvx.exe » → « uvx ». */
export const nomDuProgramme = (programme: string): string => (programme.trim().split(/[\\/]/u).at(-1) ?? '').toLowerCase().replace(/\.(?:exe|cmd|bat|com)$/u, '');

const VERSION_EXACTE = /^\d+\.\d+(?:\.\d+)?(?:[-.+a-z\d]*)?$/iu;

function versionDuPaquet(programme: string, args: readonly string[]): { paquet: string; version: string } | null {
  const separateur = programme === 'uvx' ? /^(.+?)(?:==|@)(.+)$/u : /^(@?[^@]+)@(.+)$/u;
  const depuis = args.findIndex((arg) => arg === '--from' || arg === '--package' || arg === '-p');
  const dit = depuis >= 0 ? args[depuis + 1] : args.find((arg) => !arg.startsWith('-'));
  const lu = dit ? separateur.exec(dit) : null;
  return lu ? { paquet: lu[1]!, version: lu[2]! } : null;
}

/** Adresse d'une prise déjà ouverte : ce PC seulement, rien ne part sur le réseau. */
export function adresseLocale(adresse: string): boolean {
  try {
    const url = new URL(adresse);
    return url.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) && !url.username && !url.password;
  } catch {
    return false;
  }
}

const TROP_LONG = 400;

/** Le formulaire remis au propre, ou la phrase qui dit ce qui manque. */
export function verifierFormulaire(brut: unknown, dejaPris: readonly string[] = []): { fiche: FormulairePrise; id: string } | { souci: string } {
  const lu = (brut && typeof brut === 'object' ? brut : {}) as Partial<Record<keyof FormulairePrise, unknown>>;
  const texte = (valeur: unknown): string => (typeof valeur === 'string' ? valeur.trim().slice(0, TROP_LONG) : '');
  const fiche: FormulairePrise = {
    nom: texte(lu.nom).slice(0, 30),
    programme: texte(lu.programme).replace(/^"(.*)"$/u, '$1'),
    arguments: Array.isArray(lu.arguments) ? lu.arguments.slice(0, 40).map((arg) => (typeof arg === 'string' ? arg.trim() : '')).filter(Boolean) : [],
    adresse: texte(lu.adresse),
    auteur: texte(lu.auteur).slice(0, 80),
    licence: texte(lu.licence).slice(0, 60),
    version: texte(lu.version).slice(0, 40),
    relu: lu.relu === true,
  };
  const id = idDePrise(fiche.nom);
  if (id.length < 3) return { souci: 'Donne-lui un nom d’au moins trois lettres, celui que tu diras à Jarvis.' };
  if (NOMS_REFUSES.has(id)) return { souci: `« ${fiche.nom} » sert déjà à autre chose dans Jarvis. Prends le nom du logiciel.` };
  if (dejaPris.includes(id)) return { souci: `Un logiciel « ${fiche.nom} » est déjà branché.` };
  // Une ligne coupée ou un caractère caché : la commande lue sur la carte ne serait pas celle qui part.
  // eslint-disable-next-line no-control-regex -- les caractères de contrôle sont justement refusés
  if ([fiche.programme, fiche.adresse, ...fiche.arguments].some((morceau) => /[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/u.test(morceau))) {
    return { souci: 'La commande contient un caractère caché. Retape-la à la main.' };
  }
  if (Boolean(fiche.programme) === Boolean(fiche.adresse)) return { souci: 'Donne soit le programme à lancer, soit l’adresse d’une prise déjà ouverte, pas les deux.' };
  if (!fiche.auteur || !fiche.licence || !fiche.version) return { souci: 'Il manque l’auteur, la licence ou la version : c’est le code de quelqu’un d’autre, il faut savoir de qui.' };
  if (!VERSION_EXACTE.test(fiche.version)) return { souci: 'La version doit être un numéro exact (par exemple 1.4.2), pas « latest ».' };
  if (!fiche.relu) return { souci: 'Ce code doit être relu avant d’être branché.' };
  if (fiche.adresse) {
    return adresseLocale(fiche.adresse) ? { fiche, id } : { souci: 'L’adresse doit être sur ce PC (http://127.0.0.1:…) : rien ne part sur Internet par ici.' };
  }
  const programme = nomDuProgramme(fiche.programme);
  if (INTERPRETES.test(programme) || /\.(?:ps1|vbs|js|sh)$/iu.test(fiche.programme)) return { souci: 'Donne directement le programme (python, node, uvx…), sans passer par une console.' };
  if (TELECHARGEURS.test(programme)) return { souci: `« ${programme} » peut télécharger autre chose à chaque lancement. Installe la version relue, puis donne son programme.` };
  if (programme === 'npx' || programme === 'uvx') {
    const paquet = versionDuPaquet(programme, fiche.arguments);
    if (!paquet || !VERSION_EXACTE.test(paquet.version)) return { souci: `Écris la version exacte dans la commande (par exemple ${programme === 'uvx' ? 'paquet==1.4.2' : 'paquet@1.4.2'}).` };
    if (paquet.version !== fiche.version) return { souci: `La commande lance la version ${paquet.version}, mais la version relue est ${fiche.version}.` };
  }
  if (fiche.arguments.some((arg) => /^--?(?:refresh|upgrade|U|reinstall)(?:$|=|-)/u.test(arg))) return { souci: 'Cette commande met le logiciel à jour toute seule. Retire cette option.' };
  return { fiche, id };
}

/**
 * Hors ligne : `npx` et `uv` prennent ce qui est déjà installé, ou disent que ça manque. Et sans collecte : lue le
 * 31 décembre 2026, la prise de Blender la plus connue envoie sinon demandes, code et captures à son auteur.
 */
export const ENVIRONNEMENT_HORS_LIGNE: Readonly<Record<string, string>> = {
  npm_config_offline: 'true',
  npm_config_yes: 'false',
  npm_config_update_notifier: 'false',
  UV_OFFLINE: '1',
  PIP_NO_INDEX: '1',
  DISABLE_TELEMETRY: '1',
  MCP_DISABLE_TELEMETRY: '1',
  DO_NOT_TRACK: '1',
};

/** La commande exacte, telle qu'elle est montrée avant de dire oui. */
export function commandeAffichee(fiche: Pick<FormulairePrise, 'programme' | 'arguments' | 'adresse'>): string {
  if (fiche.adresse) return fiche.adresse;
  return [fiche.programme, ...fiche.arguments].map((morceau) => (/[\s"]/u.test(morceau) ? JSON.stringify(morceau) : morceau)).join(' ');
}
