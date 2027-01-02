/**
 * Ce qu'un changement demandé va faire, dit en français simple au-dessus de ses lignes (carte 12b).
 *
 * Tout est **calculé** en comparant le fichier d'avant et celui d'après : le modèle qui demande l'accord n'écrit rien
 * ici, il pourrait se tromper ou rassurer à tort. Ce que ce code ne sait pas lire est dit tel quel (« je ne sais pas
 * expliquer »), jamais deviné, et jamais « sans danger ».
 */
import { redactSecrets } from '../security/redact.js';
import { isTestFile } from './fixProof.js';

export interface Explication {
  /** Ce qui mérite attention, à lire en premier. */
  attention: string[];
  phrases: string[];
  /** Fichier trop long pour être lu : ses lignes sont repliées, un clic les montre. */
  replie: boolean;
}

export interface ChangementDeFichier {
  path: string;
  /** `null` : le fichier n'existe pas encore. */
  avant: string | null;
  /** `null` : le fichier sera supprimé. */
  apres: string | null;
}

/** `court` : la même chose en deux mots, quand il y a trop à dire pour trois phrases. */
interface Dit {
  rang: 'attention' | 'inconnu' | 'normal';
  texte: string;
  court?: string;
}

const PHRASES_MAX = 3;
const NOMS_MAX = 5;

// eslint-disable-next-line no-control-regex -- un nom écrit par le modèle ne doit ni couper ni retourner la phrase.
const ILLISIBLE = /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g;
/** Un morceau du fichier dans une phrase : court, sur une ligne, sans secret, toujours entre guillemets. */
function cite(valeur: unknown, max = 80): string {
  const brut = typeof valeur === 'string' ? valeur : (JSON.stringify(valeur) ?? '');
  const texte = masquerSecrets(brut).replace(ILLISIBLE, ' ').replace(/[«»]/g, '"').replace(/\s+/g, ' ').trim();
  return `« ${texte.length > max ? `${texte.slice(0, max)}…` : texte} »`;
}

const SECRETS: ReadonlyArray<[RegExp, string]> = [
  [/\b(?:npm_|github_pat_|gh[opsu]_|glpat-)[A-Za-z0-9_-]{8,}/g, '[caché]'],
  [/(_(?:authToken|auth|password)\s*=\s*)[^\s"]+/gi, '$1[caché]'],
  [/(:\/\/)[^\s/@:"']*:[^\s/@"']+@/g, '$1[caché]@'],
  [/((?:password|passwd|secret|token)["']?\s*[:=]\s*["']?)(?!\[|\$\{?\{?)[^\s"',}]{6,}/gi, '$1[caché]'],
];
/** Une ligne de la carte, sans mot de passe ni clé. */
export function masquerSecrets(texte: string): string {
  return SECRETS.reduce((reste, [motif, par]) => reste.replace(motif, par), redactSecrets(texte));
}

type Objet = Record<string, unknown>;
const estObjet = (valeur: unknown): valeur is Objet => typeof valeur === 'object' && valeur !== null && !Array.isArray(valeur);
function lireJson(texte: string): Objet | null {
  try {
    const lu: unknown = JSON.parse(texte.replace(/^\ufeff/, ''));
    return estObjet(lu) ? lu : null;
  } catch {
    return null;
  }
}
/** La même clé écrite deux fois : la dernière compte, et la ligne qu'on lit peut ne rien faire. */
function clesEnDouble(texte: string): boolean {
  const ecrites = [...texte.matchAll(/"(?:\\.|[^"\\])*"(\s*:)?/g)].filter(([, deux]) => deux !== undefined).length;
  const compter = (un: unknown): number => (typeof un !== 'object' || un === null ? 0 : (Array.isArray(un) ? 0 : Object.keys(un).length) + Object.values(un).reduce((total: number, dedans) => total + compter(dedans), 0));
  return ecrites > compter(lireJson(texte));
}
const pareil = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);
const champ = (objet: Objet, nom: string): Objet => (Object.hasOwn(objet, nom) && estObjet(objet[nom]) ? objet[nom] : {});
const lu = (objet: Objet, nom: string): unknown => (Object.hasOwn(objet, nom) ? objet[nom] : undefined);

function liste(noms: readonly string[]): string {
  const montres = noms.slice(0, NOMS_MAX);
  const reste = noms.length - montres.length;
  return montres.join(', ') + (reste > 0 ? ` et ${reste} autre${reste > 1 ? 's' : ''}` : '');
}
const nombre = (n: number, un: string, plusieurs: string): string => (n === 1 ? un : `${n} ${plusieurs}`);
const inconnu = (quoi: string): Dit => ({ rang: 'inconnu', texte: `Je ne sais pas expliquer ce qui change dans ${quoi} : regarde ces lignes avant d’accepter.` });

const NUMERO = /^[~^=v]*(\d+(?:\.\d+){0,2}(?:-[\w.]+)?)$/;
/** « ^12.0.0 » se dit « version 12 ». */
function version(brut: unknown): string {
  const numero = typeof brut === 'string' ? NUMERO.exec(brut.trim())?.[1] : undefined;
  if (numero) return `version ${numero.includes('-') ? numero : numero.replace(/(?:\.0)+$/, '')}`;
  if (typeof brut === 'string' && /^(?:\*|x|latest|next|)$/i.test(brut.trim())) return 'sans version fixée';
  return `version ${cite(brut, 60)}`;
}
/** Tout ce qui n'est ni un numéro ni une plage de numéros vient d'ailleurs que du magasin npm. */
const VIENT_D_AILLEURS = /[/:]/;
const GROUPES = ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies'] as const;

function programmes(paquet: Objet): Map<string, { version: unknown; groupe: string }> {
  const tous = new Map<string, { version: unknown; groupe: string }>();
  for (const groupe of [...GROUPES].reverse())
    for (const [nom, valeur] of Object.entries(champ(paquet, groupe))) tous.set(nom, { version: valeur, groupe });
  return tous;
}

function direProgrammes(avant: Objet, apres: Objet): Dit[] {
  const [vieux, neufs] = [programmes(avant), programmes(apres)];
  const dits: Dit[] = [];
  const ajoutes = [...neufs].filter(([nom]) => !vieux.has(nom));
  const change = [...neufs].filter(([nom, un]) => vieux.has(nom) && !pareil(vieux.get(nom)!.version, un.version));
  if (ajoutes.length === 1) dits.push({ rang: 'attention', texte: `Ton projet va utiliser un nouveau programme : ${nomDe(ajoutes[0]![0])}, ${version(ajoutes[0]![1].version)}.` });
  else if (ajoutes.length) dits.push({ rang: 'attention', texte: `Ton projet va utiliser ${ajoutes.length} nouveaux programmes : ${liste(ajoutes.map(([nom, un]) => `${nomDe(nom)} (${version(un.version)})`))}.` });
  const ailleurs = [...ajoutes, ...change].filter(([, un]) => typeof un.version === 'string' && VIENT_D_AILLEURS.test(un.version));
  if (ailleurs.length) dits.push({ rang: 'attention', texte: `Attention, ${liste(ailleurs.map(([nom]) => nomDe(nom)))} ne vient pas du magasin habituel (npm), mais de : ${liste(ailleurs.map(([, un]) => cite(un.version)))}.` });
  const retires = [...vieux.keys()].filter((nom) => !neufs.has(nom));
  if (retires.length) dits.push({ rang: 'normal', texte: `Ton projet n’utilisera plus ${liste(retires.map(nomDe))}.`, court: `${nombre(retires.length, 'un programme retiré', 'programmes retirés')} (${liste(retires.map(nomDe))})` });
  if (change.length) {
    const passe = ([nom, un]: (typeof change)[number]): string => {
      const [de, a] = [version(vieux.get(nom)!.version), version(un.version)];
      return de === a ? `${nomDe(nom)} passe de ${cite(vieux.get(nom)!.version)} à ${cite(un.version)}` : `${nomDe(nom)} passe de la ${de} à la ${a}`.replace(/(de|à) la sans version fixée/g, (_, mot: string) => (mot === 'de' ? 'd’aucune version fixée' : 'à aucune version fixée'));
    };
    dits.push({ rang: 'normal', texte: `${change.slice(0, NOMS_MAX).map(passe).join(' ; ')}${change.length > NOMS_MAX ? ` ; et ${change.length - NOMS_MAX} autres` : ''}.`, court: `${nombre(change.length, 'un programme change', 'programmes changent')} de version (${liste(change.map(([nom]) => nomDe(nom)))})` });
  }
  // Le même nom noté ailleurs : le projet l'installe toujours, mais pas pour la même raison.
  const ranges = [...neufs].filter(([nom, un]) => vieux.has(nom) && vieux.get(nom)!.groupe !== un.groupe);
  if (ranges.length) dits.push({ rang: 'normal', texte: `${liste(ranges.map(([nom]) => nomDe(nom)))} change de liste : « ${vieux.get(ranges[0]![0])!.groupe} » devient « ${ranges[0]![1].groupe} ».`, court: `${liste(ranges.map(([nom]) => nomDe(nom)))} change de liste` });
  // Noté deux fois (« dependencies » et « devDependencies ») : la comparaison ci-dessus n'en voit qu'un.
  if (!dits.length && GROUPES.some((groupe) => !pareil(champ(avant, groupe), champ(apres, groupe))) && GROUPES.some((groupe) => !memeContenu(champ(avant, groupe), champ(apres, groupe)))) dits.push(inconnu('la liste des programmes'));
  return dits;
}
const memeContenu = (a: Objet, b: Objet): boolean => Object.keys(a).length === Object.keys(b).length && Object.entries(a).every(([cle, valeur]) => Object.hasOwn(b, cle) && pareil(valeur, b[cle]));
/** Un nom normal se lit tel quel ; un nom étrange est mis entre guillemets, coupé et nettoyé. */
const nomDe = (nom: string): string => (/^(?:@[\w.-]+\/)?[\w.-]{1,60}$/.test(nom) ? nom : cite(nom, 60));

/** Ce que npm lance de lui-même quand on installe les programmes du projet. */
const A_L_INSTALLATION = new Set(['preinstall', 'install', 'postinstall', 'preprepare', 'prepare', 'postprepare', 'prepublish', 'dependencies']);
const COMMANDES_NPM = new Set(['test', 'start', 'stop', 'restart', 'version', 'publish', 'pack', 'install']);
/** « echo ok », « … || true », « exit 0 » : vert quoi qu'il arrive. */
const TOUJOURS_VERT = /^\s*(?:echo\b|true\b|:\s*$|exit 0|rem\b)|(?:\|\||;|&)\s*(?:true\b|exit 0|echo\b|:\s*$)|passWithNoTests|process\.exit\(0?\)/i;
const CONNUES: Record<string, string> = {
  build: 'qui fabrique ton projet',
  start: 'qui lance ton projet',
  dev: 'qui lance ton projet pendant que tu travailles dessus',
  lint: 'qui vérifie le style du code',
  typecheck: 'qui vérifie le code',
};

function direCommandes(avant: Objet, apres: Objet): Dit[] {
  const [vieux, neufs] = [champ(avant, 'scripts'), champ(apres, 'scripts')];
  const dits: Dit[] = [];
  const autres: Record<'ajoutée' | 'changée' | 'retirée', string[]> = { ajoutée: [], changée: [], retirée: [] };
  for (const nom of new Set([...Object.keys(vieux), ...Object.keys(neufs)])) {
    const [a, b] = [lu(vieux, nom), lu(neufs, nom)];
    if (pareil(a, b)) continue;
    const autour = /^(pre|post)(.+)$/.exec(nom);
    const entoure = autour && (Object.hasOwn(neufs, autour[2]!) || COMMANDES_NPM.has(autour[2]!)) ? autour : null;
    if (A_L_INSTALLATION.has(nom) || entoure) {
      const quand = A_L_INSTALLATION.has(nom) ? 'quand on installe le projet' : `${entoure![1] === 'pre' ? 'avant' : 'après'} ${cite(entoure![2], 40)}`;
      if (b === undefined) dits.push({ rang: 'normal', texte: `La commande qui se lançait toute seule ${quand} est retirée.`, court: `une commande automatique retirée (${cite(nom, 40)})` });
      else dits.push({ rang: 'attention', texte: `Une commande se lancera toute seule ${quand} : ${cite(b)}${a === undefined ? '' : ` (avant : ${cite(a)})`}.` });
    } else if (nom === 'test' || /^test[:_-]/.test(nom)) {
      const laquelle = nom === 'test' ? 'La commande qui lance tes essais' : `La commande d’essais ${cite(nom, 40)}`;
      if (b === undefined) dits.push({ rang: 'attention', texte: `${laquelle} est retirée : ces essais ne seront plus lancés.` });
      else if (TOUJOURS_VERT.test(String(b)) && (a === undefined || !TOUJOURS_VERT.test(String(a)))) dits.push({ rang: 'attention', texte: `${laquelle} devient ${cite(b)} : elle pourrait dire que tout va bien sans rien vérifier.` });
      else if (a === undefined) dits.push({ rang: 'normal', texte: `Une commande est ajoutée pour lancer des essais : ${cite(nom, 40)}.`, court: `commande ajoutée (${cite(nom, 40)})` });
      else dits.push({ rang: 'normal', texte: `${laquelle} change.`, court: 'la commande des essais' });
    } else if (a !== undefined && b !== undefined && Object.hasOwn(CONNUES, nom)) dits.push({ rang: 'normal', texte: `La commande ${CONNUES[nom]} change.`, court: `la commande ${cite(nom, 40)}` });
    else autres[a === undefined ? 'ajoutée' : b === undefined ? 'retirée' : 'changée'].push(cite(nom, 40));
  }
  for (const [quoi, noms] of Object.entries(autres)) {
    if (!noms.length) continue;
    dits.push({ rang: 'normal', texte: noms.length === 1 ? `Une commande du projet est ${quoi} : ${noms[0]}.` : `${noms.length} commandes du projet sont ${quoi}s : ${liste(noms)}.`, court: `${nombre(noms.length, 'une commande', 'commandes')} ${quoi}${noms.length > 1 ? 's' : ''} (${liste(noms)})` });
  }
  return dits;
}

const LIBELLES: Record<string, string> = { version: 'le numéro de version du projet', name: 'le nom du projet', description: 'la description du projet', author: 'l’auteur du projet', license: 'la licence du projet', keywords: 'les mots-clés du projet' };

function direPaquet(avant: Objet, apres: Objet): Dit[] {
  const dits = [...direProgrammes(avant, apres), ...direCommandes(avant, apres)];
  const faits = new Set<string>([...GROUPES, 'scripts']);
  const inconnus: string[] = [];
  for (const nom of new Set([...Object.keys(avant), ...Object.keys(apres)])) {
    const [a, b] = [lu(avant, nom), lu(apres, nom)];
    if (pareil(a, b)) continue;
    // Un groupe qui n'est pas une liste de noms (« scripts »: "x") n'a pas été lu plus haut.
    if (faits.has(nom) && [a, b].every((un) => un === undefined || estObjet(un))) continue;
    if (nom === 'private' && a === true) dits.push({ rang: 'attention', texte: 'Le projet n’est plus marqué « privé » : il pourrait être mis en ligne sur npm par erreur.' });
    else if (nom === 'private' && b === true) dits.push({ rang: 'normal', texte: 'Le projet est marqué « privé » : npm refusera de le mettre en ligne.', court: 'le projet marqué « privé »' });
    else if (Object.hasOwn(LIBELLES, nom)) {
      const quoi = LIBELLES[nom]!;
      const [Quoi, pluriel] = [quoi.charAt(0).toUpperCase() + quoi.slice(1), nom === 'keywords'];
      dits.push({ rang: 'normal', texte: b === undefined ? `${Quoi} ${pluriel ? 'sont retirés' : 'est retiré'}${/^la |licence/.test(quoi) ? 'e' : ''}.` : `${Quoi} ${pluriel ? 'deviennent' : 'devient'} ${cite(b)}.`, court: quoi });
    } else inconnus.push(cite(nom, 40));
  }
  if (inconnus.length) dits.push(inconnu(liste(inconnus)));
  return dits;
}

/** Les programmes d'un `package-lock.json`, toutes versions du format confondues. */
function verrou(contenu: Objet): Map<string, Objet> {
  const tous = new Map<string, Objet>();
  for (const [chemin, un] of Object.entries(champ(contenu, 'packages'))) if (chemin && estObjet(un)) tous.set(chemin, un);
  const anciens = (liste: Objet, parent: string): void => {
    for (const [nom, un] of Object.entries(liste)) {
      if (!estObjet(un)) continue;
      const chemin = `${parent}node_modules/${nom}`;
      if (!tous.has(chemin)) tous.set(chemin, un);
      anciens(champ(un, 'dependencies'), `${chemin}/`);
    }
  };
  anciens(champ(contenu, 'dependencies'), '');
  return tous;
}
const nomDuVerrou = (chemin: string): string => nomDe(chemin.slice(chemin.lastIndexOf('node_modules/') + (chemin.includes('node_modules/') ? 13 : 1)));

function direVerrou(avant: Objet, apres: Objet): Dit[] {
  const [vieux, neufs] = [verrou(avant), verrou(apres)];
  const ajoutes = [...neufs].filter(([chemin]) => !vieux.has(chemin));
  const retires = [...vieux.keys()].filter((chemin) => !neufs.has(chemin));
  const communs = [...neufs].filter(([chemin]) => vieux.has(chemin));
  const change = communs.filter(([chemin, un]) => !pareil(vieux.get(chemin)!.version, un.version));
  const dits: Dit[] = [];
  const compte = [ajoutes.length && nombre(ajoutes.length, 'un programme ajouté', 'programmes ajoutés'), retires.length && nombre(retires.length, 'un programme retiré', 'programmes retirés'), change.length && nombre(change.length, 'un programme mis à une autre version', 'programmes mis à une autre version')].filter(Boolean);
  dits.push({ rang: ajoutes.length ? 'attention' : 'normal', texte: `Ce fichier liste tout ce que ton projet installe. ${compte.length ? `Ce qui change : ${compte.join(', ')}.` : 'Aucun programme n’est ajouté, retiré ni changé de version.'}` });
  const lancent = [...ajoutes, ...communs.filter(([chemin]) => vieux.get(chemin)!.hasInstallScript !== true), ...change].filter(([, un]) => un.hasInstallScript === true).map(([chemin]) => nomDuVerrou(chemin));
  if (lancent.length) dits.push({ rang: 'attention', texte: `Une commande se lancera toute seule à l’installation de : ${liste([...new Set(lancent)])}.` });
  const source = (un: Objet): string => (typeof un.resolved === 'string' ? un.resolved : '');
  const ailleurs = [...neufs].filter(([chemin, un]) => source(un) && un.link !== true && !source(un).startsWith('https://registry.npmjs.org/') && (!vieux.has(chemin) || source(vieux.get(chemin)!) !== source(un)));
  if (ailleurs.length) dits.push({ rang: 'attention', texte: `Attention, ${liste(ailleurs.map(([chemin]) => nomDuVerrou(chemin)))} ne vient pas du magasin habituel (npm), mais de : ${liste(ailleurs.map(([, un]) => cite(source(un))))}.` });
  const substitues = communs.filter(([chemin, un]) => pareil(vieux.get(chemin)!.version, un.version) && ((vieux.get(chemin)!.integrity !== undefined && !pareil(vieux.get(chemin)!.integrity, un.integrity)) || (source(vieux.get(chemin)!) !== '' && source(vieux.get(chemin)!) !== source(un))));
  if (substitues.length) dits.push({ rang: 'attention', texte: `Le contenu attendu de ${liste(substitues.map(([chemin]) => nomDuVerrou(chemin)))} change, alors que sa version ne change pas.` });
  return dits;
}

const lignesDe = (texte: string): string[] => texte.split(/\r?\n/).map((ligne) => ligne.trim()).filter(Boolean);
const differences = (avant: string, apres: string): { plus: string[]; moins: string[] } => {
  const [vieux, neufs] = [lignesDe(avant), lignesDe(apres)];
  return { plus: neufs.filter((ligne) => !vieux.includes(ligne)), moins: vieux.filter((ligne) => !neufs.includes(ligne)) };
};
const PRIVE = /\.env|secret|credential|\.pem|\.key|\.npmrc|token/i;

function direIgnores(avant: string, apres: string): Dit[] {
  const regles = (lignes: string[]): string[] => lignes.filter((ligne) => !ligne.startsWith('#'));
  const { plus, moins } = differences(avant, apres);
  const dits: Dit[] = [];
  const montres = [...regles(moins).filter((ligne) => !ligne.startsWith('!')), ...regles(plus).filter((ligne) => ligne.startsWith('!')).map((ligne) => ligne.slice(1))];
  const caches = [...regles(plus).filter((ligne) => !ligne.startsWith('!')), ...regles(moins).filter((ligne) => ligne.startsWith('!')).map((ligne) => ligne.slice(1))];
  if (montres.length) {
    const prives = montres.some((ligne) => PRIVE.test(ligne));
    dits.push({ rang: prives ? 'attention' : 'normal', texte: `Ces fichiers pourront entrer dans l’historique du projet, et partir en ligne avec lui : ${liste(montres.map((ligne) => cite(ligne, 40)))}.${prives ? ' Ils peuvent contenir des mots de passe.' : ''}` });
  }
  if (caches.length) dits.push({ rang: 'normal', texte: `Ces fichiers n’entreront plus dans l’historique du projet, sauf s’ils y sont déjà : ${liste(caches.map((ligne) => cite(ligne, 40)))}.` });
  // Les mêmes règles dans un autre ordre ne disent pas forcément la même chose.
  if (!dits.length) dits.push(pareil(regles(lignesDe(avant)), regles(lignesDe(apres))) ? { rang: 'normal', texte: 'Seules des remarques changent dans ce fichier.' } : inconnu('l’ordre de ces lignes'));
  return dits;
}

const PAQUET_NET = /<Package(?:Reference|Version)\b[^>]*?\b(?:Include|Update)="([^"]+)"[^>]*?(?:\bVersion="([^"]*)"[^>]*?)?(?:\/>|>(?:\s*<Version>([^<]*)<\/Version>)?[\s\S]*?<\/Package(?:Reference|Version)>)/g;
const COMMANDE_NET = /<(?:Exec|UsingTask)\b|<(?:Pre|Post)BuildEvent\b/g;

function direProjetNet(avant: string, apres: string): Dit[] {
  const lire = (texte: string): Objet => ({ dependencies: Object.fromEntries([...texte.matchAll(PAQUET_NET)].map(([, nom, a, b]) => [nom!, a ?? b ?? '*'])) });
  const dits = direProgrammes(lire(avant), lire(apres));
  const commandes = (texte: string): number => (texte.match(COMMANDE_NET) ?? []).length;
  if (commandes(apres) > commandes(avant)) dits.unshift({ rang: 'attention', texte: 'Une commande se lancera toute seule quand on fabrique ce projet.' });
  const reste = (texte: string): string => texte.replace(PAQUET_NET, '').replace(/\s+/g, '');
  if (reste(avant) !== reste(apres)) dits.push(inconnu('le reste de ce fichier'));
  return dits;
}

const ESSAI = /(?<![\w.])(?:it|test)(?:\.\w+)*(?:\([^()]*\))?\(\s*(['"`])((?:\\.|(?!\1)[^\\])*)\1/g;
const MIS_DE_COTE = /(?<![\w.])(?:(?:it|test|describe)\.(?:skip|todo|only)|x(?:it|describe))\b/g;
function direEssais(avant: string, apres: string): Dit[] {
  const noms = (texte: string): string[] => [...texte.matchAll(ESSAI)].map(([, , nom]) => nom!);
  const [vieux, neufs] = [noms(avant), noms(apres)];
  const retires = vieux.filter((nom) => !neufs.includes(nom));
  const ajoutes = neufs.filter((nom) => !vieux.includes(nom));
  const compte = (texte: string): number => (texte.match(MIS_DE_COTE) ?? []).length;
  const dits: Dit[] = [];
  if (retires.length) dits.push({ rang: 'attention', texte: `${nombre(retires.length, 'Un essai est retiré ou renommé', 'essais sont retirés ou renommés')} : ${liste(retires.map((nom) => cite(nom, 60)))}.` });
  if (compte(apres) > compte(avant)) dits.push({ rang: 'attention', texte: 'Des essais sont mis de côté : ils ne vérifieront plus rien.' });
  if (ajoutes.length) dits.push({ rang: 'normal', texte: `${nombre(ajoutes.length, 'Un essai est ajouté', 'essais sont ajoutés')} : ${liste(ajoutes.map((nom) => cite(nom, 60)))}.` });
  return [...dits, inconnu('le code de ces essais')];
}

/** À quoi sert un fichier dont Jarvis ne sait pas lire les lignes. `attention` : il peut lancer ou ouvrir quelque chose. */
const SERT_A: ReadonlyArray<{ si: RegExp; dit: string; attention?: boolean }> = [
  { si: /(^|\/)\.npmrc$/, dit: 'Ce fichier règle d’où viennent les programmes de ton projet.', attention: true },
  { si: /(^|\/)nuget\.config$/, dit: 'Ce fichier règle d’où viennent les programmes de ton projet.', attention: true },
  { si: /^\.github\//, dit: 'Ce fichier peut lancer des commandes en ligne, sur GitHub.', attention: true },
  { si: /\.manifest$/, dit: 'Ce fichier dit quels droits ton application demande à Windows.', attention: true },
  { si: /(^|\/)(?:vite|vitest)\.config\.[cm]?[jt]s$/, dit: 'Ce fichier règle comment ton projet est fabriqué et essayé.', attention: true },
  { si: /(^|\/)tsconfig[^/]*\.json$/, dit: 'Ce fichier règle comment ton code est vérifié.' },
  { si: /(^|\/)eslint\.config\.[cm]?[jt]s$|(^|\/)\.editorconfig$/, dit: 'Ce fichier règle le style du code.' },
];

const PAQUET = /(^|\/)package\.json$/;
const VERROU = /(^|\/)(?:package-lock|npm-shrinkwrap)\.json$/;
const PROJET_NET = /\.(?:csproj|vbproj|fsproj|props|targets)$/;

function lire(path: string, avant: string, apres: string): Dit[] {
  if (PAQUET.test(path) || VERROU.test(path)) {
    const [a, b] = [avant ? lireJson(avant) : {}, lireJson(apres)];
    if (!b) return [{ rang: 'attention', texte: 'Après ce changement, ce fichier ne pourra plus être lu : ton projet risque de ne plus se lancer.' }, inconnu('ce fichier')];
    if (!a) return [inconnu('ce fichier')];
    const dits = VERROU.test(path) ? direVerrou(a, b) : direPaquet(a, b);
    if (clesEnDouble(apres) && !(avant && clesEnDouble(avant))) dits.push({ rang: 'inconnu', texte: 'Une même clé est écrite deux fois dans ce fichier, et seule la dernière compte : regarde ces lignes avant d’accepter.' });
    return dits.length ? dits : [{ rang: 'normal', texte: 'Seule la présentation du fichier change, pas ce qu’il dit.' }];
  }
  if (/(^|\/)\.gitignore$/.test(path)) return direIgnores(avant, apres);
  if (PROJET_NET.test(path)) return direProjetNet(avant, apres);
  if (isTestFile(path) && /\.[cm]?[jt]sx?$/.test(path)) return direEssais(avant, apres);
  const sert = SERT_A.find(({ si }) => si.test(path));
  return [...(sert ? [{ rang: sert.attention ? 'attention' : 'normal', texte: sert.dit } as Dit] : []), inconnu('ce fichier')];
}

function direSuppression(path: string, avant: string): Dit[] {
  const dits: Dit[] = [{ rang: 'attention', texte: 'Ce fichier sera supprimé.' }];
  if (isTestFile(path)) dits.push({ rang: 'attention', texte: 'Il contient des essais : ce qu’ils vérifiaient ne sera plus vérifié.' });
  else if (PAQUET.test(path)) dits.push({ rang: 'attention', texte: 'Sans lui, ton projet ne sait plus quels programmes installer ni comment se lancer.' });
  else if (/(^|\/)\.gitignore$/.test(path) && lignesDe(avant).some((ligne) => PRIVE.test(ligne))) dits.push({ rang: 'attention', texte: 'Il tenait des fichiers privés hors de l’historique du projet : ils pourront y entrer.' });
  return dits;
}

/** Les phrases d'une carte. `null` partout où rien ne peut être lu : la carte le dit au lieu de se taire. */
export function expliquerChangement({ path, avant, apres }: ChangementDeFichier): Explication {
  const chemin = path.replace(/\\/g, '/').toLowerCase();
  const normal = (texte: string): string => texte.replace(/\r\n/g, '\n');
  let dits: Dit[];
  if (avant === null && apres === null) dits = [{ rang: 'inconnu', texte: 'Je n’arrive pas à montrer ce changement : dans le doute, refuse.' }];
  else if (apres === null) dits = direSuppression(chemin, avant!);
  else if (avant !== null && normal(avant) === normal(apres)) dits = [{ rang: 'normal', texte: 'Aucune ligne ne change dans ce fichier.' }];
  else {
    dits = lire(chemin, normal(avant ?? ''), normal(apres));
    if (avant === null) dits.unshift({ rang: 'normal', texte: 'Un nouveau fichier est créé.', court: 'nouveau fichier' });
    if (masquerSecrets(apres) !== apres || (avant !== null && masquerSecrets(avant) !== avant)) dits.push({ rang: 'attention', texte: 'Ce fichier contient sans doute un mot de passe ou une clé : je le cache sur cette carte.' });
  }
  const attention = dits.filter(({ rang }) => rang === 'attention').map(({ texte }) => texte);
  const inconnus = dits.filter(({ rang }) => rang === 'inconnu').map(({ texte }) => texte);
  const normaux = dits.filter(({ rang }) => rang === 'normal');
  // Trop à dire : ce qui mérite attention et ce qui n'est pas expliqué restent entiers, le reste tient en une phrase.
  const serre = dits.length > PHRASES_MAX && normaux.length > 1;
  const reste = serre ? [`Il y a aussi : ${normaux.map(({ court, texte }) => court ?? texte.replace(/\.$/, '')).join(', ')}.`] : normaux.map(({ texte }) => texte);
  return { attention, phrases: [...reste, ...inconnus], replie: VERROU.test(chemin) };
}
