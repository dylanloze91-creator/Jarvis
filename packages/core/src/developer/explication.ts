/**
 * Ce qu'un changement demandé va faire, dit en français simple au-dessus de ses lignes (carte 12b).
 *
 * Tout est **calculé** en comparant le fichier d'avant et celui d'après : le modèle qui demande l'accord n'écrit rien
 * ici, il pourrait se tromper ou rassurer à tort. Ce que ce code ne sait pas lire est dit tel quel (« je ne sais pas
 * expliquer »), jamais deviné, et jamais « sans danger ».
 */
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
  return texte.length > max ? `« ${texte.slice(0, max)}… » (coupé ici)` : `« ${texte} »`;
}

const CACHE = '[caché]';
/** Ce qui se reconnaît à sa forme, où que ce soit. */
const FORMES_SECRETES: readonly RegExp[] = [
  // Une clé npm : 36 lettres et chiffres d'affilée. « npm_config_registry » est un nom, et il dit d'où viennent les programmes.
  /\bnpm_[A-Za-z0-9]{36,}/g,
  /\b(?:github_pat_|gh[opsu]_|glpat-|GOCSPX-|tvly-|[sr]k_(?:live|test)_|xox[baprs]-)[A-Za-z0-9_-]{8,}/g,
  /\bsk-(?=[\w-]*\d)[A-Za-z0-9_-]{16,}|\bAIza[\w-]{20,}|\bya29\.[\w.~+/-]{8,}|\bAKIA[0-9A-Z]{12,}|\beyJ[\w-]{8,}\.[\w-]{8,}(?:\.[\w-]*)?/g,
];
const MOTS_SECRETS = new Set(['password', 'passwords', 'passwd', 'passphrase', 'pass', 'pwd', 'secret', 'secrets', 'token', 'motdepasse', 'apikey', 'authtoken', 'de_passe', 'api_key', 'access_key', 'private_key', 'secret_key']);
/** « DB_PASS », « motDePasse », « DISCORD_TOKEN_PROD » ; ni « compass », ni « jsonwebtoken ». */
function nomSecret(nom: string): boolean {
  const mots = nom.replace(/([a-z\d])([A-Z])/g, '$1_$2').toLowerCase().split(/[_.-]+/).filter(Boolean);
  if (mots.length > 1 && /^(?:prod|dev|test)$/.test(mots.at(-1)!)) mots.pop();
  return MOTS_SECRETS.has(mots.at(-1) ?? '') || MOTS_SECRETS.has(mots.slice(-2).join('_'));
}
const VERSION_OU_RENVOI = /^(?:[~^<>=v\s]*\d+(?:\.[\dx*]+)+(?:-[\w.]+)?|[~^]\d+|\$.*|%\w+%|npm:.*|https?:.*)$/;
/** « ${NOM} », « %NOM% » : le nom d'une valeur rangée ailleurs, pas la valeur. */
const RENVOI = /^\s*(?:\$[{(].*|%\w+%)\s*$/;
/** Une phrase à l'écran ou une commande a des espaces ; un mot de passe rarement, et alors souvent un chiffre. */
const valeurSecrete = (valeur: string): boolean => valeur.length >= 6 && !VERSION_OU_RENVOI.test(valeur) && (!/\s/.test(valeur) || (/\d/.test(valeur) && !/[|&;$`/\\]|\.\w{1,4}\b/.test(valeur)));

/**
 * Un texte de la carte, sans mot de passe ni clé, avec son nombre de lignes. Seule une valeur écrite en toutes lettres
 * est cachée : jamais un type, une comparaison, un appel ou une commande, l'utilisateur doit voir ce qui sera écrit.
 * Un renvoi (« $NOM », « %NOM% » sous Windows) n'est pas une valeur.
 * (`redactSecrets`, faite pour les journaux, cache aussi du code.)
 */
export function masquerSecrets(texte: string): string {
  let cache = texte.replace(/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*-----|$)/g, (tout) => tout.replace(/[^\n]+/g, CACHE));
  for (const forme of FORMES_SECRETES) cache = cache.replace(forme, CACHE);
  return cache
    .replace(/(\bauthorization["']?\s*[:=]\s*["'`]?(?:basic|bearer|token)\s+)(?![$\s])(?!%\w+%(?:[\s"'`;|&<>()\\]|$))[^\s"'`]+/gi, `$1${CACHE}`)
    .replace(/(_(?:authToken|auth|password)\s*=\s*)(?![$=\s])(?!%\w+%(?:[\s"'`;|&<>()\\]|$))[^\s"';|&()]{4,}(?![(\w.])/g, `$1${CACHE}`)
    // « postgres://u:motdepasse@hôte », « https://jeton@hôte ».
    .replace(/(\b[a-z][a-z\d+.-]{1,20}:\/\/[^\s/:@"'`]{0,100}:)(?!\$)(?!%\w+%@)[^\s/@"'`]{1,200}@/gi, `$1${CACHE}@`)
    .replace(/(\bhttps?:\/\/)(?!%\w+%@)[^\s/:@"'`]{6,200}@/gi, `$1${CACHE}@`)
    .replace(/([?&](?:access_token|token|api_key|client_secret)=)(?!\$)(?!%\w+%(?:[\s"'`;|&<>()\\]|$))[^&\s"'`]{6,}/gi, `$1${CACHE}`)
    // Entre guillemets ; la valeur peut être à la ligne d'après.
    .replace(/(?<![\w.-])([\w.-]{2,60})(["']?\s*[:=]\s*)(["'`])((?:(?!\3)[^\\\n]|\\.){6,300})\3/g, (tout, nom: string, entre: string, guillemet: string, valeur: string) => (nomSecret(nom) && valeurSecrete(valeur) ? `${nom}${entre}${guillemet}${CACHE}${guillemet}` : tout))
    // « DB_PASS=abc123 » : s'arrête avant ce qui lancerait autre chose.
    .replace(/(?<![\w.-])([\w-]{2,60})=(?![$=])(?!%\w+%(?:[\s"'`;|&<>()\\]|$))([^\s"'`;|&$()<>]{4,200})(?!\()/g, (tout, nom: string, valeur: string) => (nomSecret(nom) && !valeur.startsWith('process.env.') && (nom === nom.toUpperCase() || /\d/.test(valeur)) ? `${nom}=${CACHE}` : tout))
    // YAML : « JWT_SECRET: abc », seul sur sa ligne.
    .replace(/^([ \t]*(?:- )?)([\w-]{2,60})(:[ \t]+)([\w./+=-]{8,200})(?=[ \t]*(?:[ \t]#.*)?$)/gm, (tout, debut: string, nom: string, entre: string, valeur: string) => (nomSecret(nom) && !VERSION_OU_RENVOI.test(valeur) && (nom === nom.toUpperCase() || /\d/.test(valeur)) ? `${debut}${nom}${entre}${CACHE}` : tout))
    .replace(/(--(?:password|token|secret|api-key)[ =](?:\\?["'])?)(?![$\-"'\\])(?!%\w+%(?:[\s"'`;|&<>()\\]|$))[^\s"'`;|&$()<>]{4,}/gi, `$1${CACHE}`)
    .replace(/<([\w.-]{2,60})>([^<\n]{4,200})(?=<\/)/g, (tout, nom: string, valeur: string) => (nomSecret(nom) && !RENVOI.test(valeur) ? `<${nom}>${CACHE}` : tout))
    .replace(/(\bkey="([\w.-]{2,60})"\s+value=")([^"]+)/gi, (tout, debut: string, nom: string, valeur: string) => (nomSecret(nom) && !RENVOI.test(valeur) ? debut + CACHE : tout));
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
  if (reste > 0) return `${montres.join(', ')} et ${reste} autre${reste > 1 ? 's' : ''}`;
  return montres.length > 1 ? `${montres.slice(0, -1).join(', ')} et ${montres.at(-1)!}` : (montres[0] ?? '');
}
const nombre = (n: number, un: string, plusieurs: string): string => (n === 1 ? un : `${n} ${plusieurs}`);
const inconnu = (quoi: string): Dit => ({ rang: 'inconnu', texte: `Je ne sais pas expliquer ce qui change dans ${quoi} : regarde ces lignes avant d’accepter.` });

const NUMERO = /^[~^=v]*(\d+(?:\.\d+){0,2}(?:-[\w.]+)?)$/;
/** « ^12.0.0 » se dit « version 12 ». */
function version(brut: unknown): string {
  if (brut === null) return 'sans version écrite ici';
  const numero = typeof brut === 'string' ? NUMERO.exec(brut.trim())?.[1] : undefined;
  if (numero) return `version ${numero.includes('-') ? numero : numero.replace(/(?:\.0)+$/, '')}`;
  if (typeof brut === 'string' && /^(?:\*|x|latest|next|)$/i.test(brut.trim())) return 'sans version fixée';
  return `version ${cite(brut, 60)}`;
}
/** Ce que le projet installe. `peerDependencies` ne fait qu'annoncer un besoin : il n'est pas expliqué. */
const GROUPES = ['dependencies', 'devDependencies', 'optionalDependencies'] as const;
type Noté = { groupe: string; version: unknown };

/** Un programme peut être noté dans deux listes : toutes comptent. */
function programmes(paquet: Objet): Map<string, Noté[]> {
  const tous = new Map<string, Noté[]>();
  for (const groupe of GROUPES) for (const [nom, valeur] of Object.entries(champ(paquet, groupe))) tous.set(nom, [...(tous.get(nom) ?? []), { groupe, version: valeur }]);
  return tous;
}

/** Ce qui n'est ni un numéro ni une plage de numéros vient d'ailleurs que du magasin npm, ou sous un autre nom. */
function direSources(avant: Map<string, Noté[]>, apres: Map<string, Noté[]>): Dit[] {
  const sortes: Record<'ailleurs' | 'pc' | 'alias', [string, unknown][]> = { ailleurs: [], pc: [], alias: [] };
  for (const [nom, notes] of apres)
    for (const { version: source } of notes) {
      if (typeof source !== 'string' || !/[/:]/.test(source) || avant.get(nom)?.some((un) => un.version === source)) continue;
      sortes[/^npm:/.test(source) ? 'alias' : /^(?:file|link|workspace|portal):|^[.~]{0,2}\//.test(source) ? 'pc' : 'ailleurs'].push([nom, source]);
    }
  const noms = (un: [string, unknown][]): string => liste(un.map(([nom]) => nomDe(nom)));
  const sources = (un: [string, unknown][]): string => liste(un.map(([, source]) => cite(source)));
  const dits: Dit[] = [];
  if (sortes.ailleurs.length) dits.push({ rang: 'attention', texte: `Attention, ${noms(sortes.ailleurs)} ne ${sortes.ailleurs.length > 1 ? 'viennent' : 'vient'} pas du magasin habituel (npm), mais de : ${sources(sortes.ailleurs)}.` });
  if (sortes.alias.length) dits.push({ rang: 'attention', texte: `Attention, sous le nom ${noms(sortes.alias)}, c’est un autre programme qui est installé : ${sources(sortes.alias)}.` });
  if (sortes.pc.length) dits.push({ rang: 'normal', texte: `${noms(sortes.pc)} ${sortes.pc.length > 1 ? 'sont pris' : 'est pris'} dans un dossier de ton PC : ${sources(sortes.pc)}.`, court: `${noms(sortes.pc)} pris dans un dossier de ton PC` });
  return dits;
}

function direProgrammes(avant: Objet, apres: Objet): Dit[] {
  const [vieux, neufs] = [programmes(avant), programmes(apres)];
  const dits: Dit[] = [];
  const ajoutes = [...neufs].filter(([nom]) => !vieux.has(nom)).map(([nom, notes]) => [nom, notes[0]!.version] as const);
  if (ajoutes.length === 1) dits.push({ rang: 'attention', texte: `Ton projet va utiliser un nouveau programme : ${nomDe(ajoutes[0]![0])}, ${version(ajoutes[0]![1])}.` });
  else if (ajoutes.length) dits.push({ rang: 'attention', texte: `Ton projet va utiliser ${ajoutes.length} nouveaux programmes : ${liste(ajoutes.map(([nom, un]) => `${nomDe(nom)} (${version(un)})`))}.` });
  dits.push(...direSources(vieux, neufs));
  const retires = [...vieux.keys()].filter((nom) => !neufs.has(nom));
  if (retires.length) dits.push({ rang: 'normal', texte: `Ton projet n’utilisera plus ${liste(retires.map(nomDe))}.`, court: `${nombre(retires.length, 'un programme retiré', 'programmes retirés')} (${liste(retires.map(nomDe))})` });
  const communs = [...neufs].filter(([nom, notes]) => vieux.has(nom) && !pareil(vieux.get(nom), notes));
  // Noté deux fois, avant ou après : laquelle compte dépend de npm, pas de cette comparaison.
  const doubles = communs.filter(([nom, notes]) => notes.length > 1 || vieux.get(nom)!.length > 1);
  const simples = communs.filter(([nom, notes]) => notes.length === 1 && vieux.get(nom)!.length === 1).map(([nom, notes]) => ({ nom, de: vieux.get(nom)![0]!, a: notes[0]! }));
  const change = simples.filter(({ de, a }) => !pareil(de.version, a.version));
  if (change.length) {
    const passe = ({ nom, de, a }: (typeof change)[number]): string => {
      const [d, v] = [version(de.version), version(a.version)];
      if (d === v || !d.startsWith('version') || !v.startsWith('version')) return `${nomDe(nom)} passe de ${cite(de.version)} à ${cite(a.version)}`;
      return `${nomDe(nom)} passe de la ${d} à la ${v}`;
    };
    dits.push({ rang: 'normal', texte: `${change.slice(0, NOMS_MAX).map(passe).join(' ; ')}${change.length > NOMS_MAX ? ` ; et ${change.length - NOMS_MAX} autres` : ''}.`, court: `${nombre(change.length, 'un programme change', 'programmes changent')} de version (${liste(change.map(({ nom }) => nomDe(nom)))})` });
  }
  const ranges = simples.filter(({ de, a }) => de.groupe !== a.groupe);
  if (ranges.length) {
    const phrase = `${liste(ranges.map(({ nom }) => nomDe(nom)))} ${ranges.length > 1 ? 'changent' : 'change'} de liste`;
    dits.push({ rang: 'normal', texte: ranges.length > 1 ? `${phrase}.` : `${phrase} : « ${ranges[0]!.de.groupe} » devient « ${ranges[0]!.a.groupe} ».`, court: phrase });
  }
  if (doubles.length) dits.push(inconnu(`${liste(doubles.map(([nom]) => nomDe(nom)))} (noté dans deux listes)`));
  return dits;
}
/** Un nom normal se lit tel quel ; un nom étrange est mis entre guillemets, coupé et nettoyé. */
const nomDe = (nom: string): string => (/^(?:@[\w.-]+\/)?[\w.-]{1,60}$/.test(nom) ? nom : cite(nom, 60));

/** Ce que npm lance de lui-même quand on installe les programmes du projet. */
const A_L_INSTALLATION = new Set(['preinstall', 'install', 'postinstall', 'preprepare', 'prepare', 'postprepare', 'prepublish', 'dependencies']);
const COMMANDES_NPM = new Set(['test', 'start', 'stop', 'restart', 'version', 'publish', 'pack', 'install']);
/** « echo ok », « … || true », « exit 0 » : vert quoi qu'il arrive. */
const TOUJOURS_VERT = /^\s*(?:$|(?:echo\b|rem\b)[^&|;]*$|true\b|:\s*$|exit 0)|\|\|\s*(?!exit [1-9])|(?:;|(?<!&)&(?!&))\s*(?:true\b|exit 0|echo\b|:\s*$)|passWithNoTests|process\.exit\(0?\)/i;
const vert = (commande: unknown): boolean => TOUJOURS_VERT.test(String(commande)) && !/\bexit [1-9]/.test(String(commande));
/** Ce qui lance vraiment des essais : un outil connu, un autre script du projet, ou un fichier. */
const LANCE_DES_ESSAIS = /\b(?:vitest|jest|mocha|ava|tap|jasmine|karma|cypress|playwright|uvu|c8|nyc|turbo|nx|lerna|node --test|(?:npm|pnpm|yarn|bun)\b.*\btest|react-scripts test|ng test)\b|\b(?:[\w./-]*(?:test|essai|spec)[\w./-]*)(?:\.[cm]?[jt]sx?)?\b/i;
const PC_LUI_MEME = /\bhttps?:\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1?\])(?![\w.-])/gi;
const VIENT_D_INTERNET = /\b(?:curl|wget|iwr|irm|invoke-webrequest|invoke-restmethod|certutil|bitsadmin)\b|https?:\/\/|\|\s*(?:sh|bash|zsh|iex|powershell|cmd)\b/i;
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
    const dehors = (commande: unknown): boolean => VIENT_D_INTERNET.test(String(commande ?? '').replace(PC_LUI_MEME, ''));
    if (b !== undefined && dehors(b) && !dehors(a)) dits.push({ rang: 'attention', texte: `Attention, la commande ${cite(nom, 40)} va chercher quelque chose sur Internet : ${cite(b, 300)}.` });
    const avantApres = a === undefined ? cite(b, 200) : `${cite(b, 200)} (avant : ${cite(a, 200)})`;
    const autour = /^(pre|post)(.+)$/.exec(nom);
    const entoure = autour && (Object.hasOwn(neufs, autour[2]!) || COMMANDES_NPM.has(autour[2]!)) ? autour : null;
    if (A_L_INSTALLATION.has(nom) || entoure) {
      const quand = A_L_INSTALLATION.has(nom) ? 'quand on installe le projet' : `${entoure![1] === 'pre' ? 'avant' : 'après'} ${cite(entoure![2], 40)}`;
      if (b === undefined) dits.push({ rang: 'normal', texte: `La commande qui se lançait toute seule ${quand} est retirée.`, court: `une commande automatique retirée (${cite(nom, 40)})` });
      else dits.push({ rang: 'attention', texte: `Une commande se lancera toute seule ${quand} : ${avantApres}.` });
    } else if (nom === 'test' || /^test[:_-]/.test(nom)) {
      const laquelle = nom === 'test' ? 'La commande qui lance tes essais' : `La commande d’essais ${cite(nom, 40)}`;
      if (b === undefined) dits.push({ rang: 'attention', texte: `${laquelle} est retirée : ces essais ne seront plus lancés.` });
      else if (vert(b) && (a === undefined || !vert(a))) dits.push({ rang: 'attention', texte: `${laquelle} devient ${cite(b)} : elle pourrait dire que tout va bien sans rien vérifier.` });
      else if (a === undefined) dits.push({ rang: 'normal', texte: `Une commande est ajoutée pour lancer des essais : ${cite(nom, 40)}.`, court: `commande ajoutée (${cite(nom, 40)})` });
      else dits.push({ rang: 'normal', texte: `${laquelle} devient ${avantApres}.`, court: `la commande des essais, ${avantApres}` });
      if (b !== undefined && !vert(b) && !LANCE_DES_ESSAIS.test(String(b))) dits.push({ rang: 'attention', texte: `Je ne sais pas si ${cite(nom, 40)} lance encore des essais.` });
    } else if (/^(?:lint|typecheck|check)\b/.test(nom) && b !== undefined && vert(b) && !(a !== undefined && vert(a))) dits.push({ rang: 'attention', texte: `La commande ${cite(nom, 40)} devient ${avantApres} : elle pourrait dire que tout va bien sans rien vérifier.` });
    else if (a !== undefined && b !== undefined && Object.hasOwn(CONNUES, nom)) dits.push({ rang: 'normal', texte: `La commande ${CONNUES[nom]} devient ${avantApres}.`, court: `la commande ${cite(nom, 40)}, ${avantApres}` });
    else autres[a === undefined ? 'ajoutée' : b === undefined ? 'retirée' : 'changée'].push(b === undefined ? cite(nom, 40) : `${cite(nom, 40)}, qui lance ${cite(b, 200)}`);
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
  for (const [chemin, un] of Object.entries(champ(contenu, 'packages'))) if (chemin && estObjet(un) && un.link !== true) tous.set(chemin, un);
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
  if (ailleurs.length) dits.push({ rang: 'attention', texte: `Attention, ${liste(ailleurs.map(([chemin]) => nomDuVerrou(chemin)))} ne ${ailleurs.length > 1 ? 'viennent' : 'vient'} pas du magasin habituel (npm), mais de : ${liste(ailleurs.map(([, un]) => cite(source(un))))}.` });
  const substitues = communs.filter(([chemin, un]) => pareil(vieux.get(chemin)!.version, un.version) && ((vieux.get(chemin)!.integrity !== undefined && !pareil(vieux.get(chemin)!.integrity, un.integrity)) || (source(vieux.get(chemin)!) !== '' && source(vieux.get(chemin)!) !== source(un))));
  if (substitues.length) dits.push({ rang: 'attention', texte: `Le contenu attendu de ${liste(substitues.map(([chemin]) => nomDuVerrou(chemin)))} change, alors que ${substitues.length > 1 ? 'leur' : 'sa'} version ne change pas.` });
  return dits;
}

const lignesDe = (texte: string): string[] => texte.split(/\r?\n/).map((ligne) => ligne.trim()).filter(Boolean);
/** « .env.example » est le modèle sans secret, fait pour être partagé. */
const MODELE = /\.(?:example|exemple|sample|template|dist)$/i;
const MOTS_PRIVES = /\.env|\.local\b|secret|credential|\.pem|\.key|\.npmrc|token/i;
const PRIVE = { test: (ligne: string): boolean => MOTS_PRIVES.test(ligne) && !MODELE.test(ligne) };
/** Au-delà, comparer chaque ligne à toutes les autres prendrait trop longtemps. */
const REGLES_MAX = 300;

/** « .env* » couvre « .env ». Étoiles lues avec deux curseurs : une expression régulière peut exploser. */
function couvre(large: string, etroit: string): boolean {
  const partout = (motif: string): string => motif.replace(/^\*\*\//, '');
  const [a, b] = [partout(large), partout(etroit)];
  // « /.env » ou « .env/ » protègent moins que « .env » : pour un fichier privé, ça se dit.
  if (PRIVE.test(b) && ((a.startsWith('/') && !b.startsWith('/')) || (a.endsWith('/') && !b.endsWith('/')))) return false;
  const nu = (motif: string): string => motif.replace(/^\/|\/$/g, '');
  const [motif, texte] = [nu(a).replace(/\*+/g, '*'), nu(b)];
  let [i, j, etoile, repere] = [0, 0, -1, 0];
  while (j < texte.length) {
    if (motif[i] === '*') [etoile, repere] = [i++, j];
    else if (i < motif.length && motif[i] === texte[j]) [i, j] = [i + 1, j + 1];
    else if (etoile >= 0 && texte[repere] !== '/') [i, j] = [etoile + 1, ++repere];
    else return false;
  }
  return motif.slice(i).replace(/\*/g, '') === '';
}

function direIgnores(avant: string, apres: string): Dit[] {
  const regles = (texte: string): string[] => lignesDe(texte).filter((ligne) => !ligne.startsWith('#'));
  const [vieux, neufs] = [regles(avant), regles(apres)];
  if (pareil(vieux, neufs)) return [{ rang: 'normal', texte: 'Seules des remarques ou des lignes vides changent dans ce fichier.' }];
  if (vieux.length > REGLES_MAX || neufs.length > REGLES_MAX) return [inconnu('ce fichier')];
  const sauf = (lignes: string[]): string[] => lignes.filter((ligne) => ligne.startsWith('!')).map((ligne) => ligne.slice(1));
  const sans = (lignes: string[]): string[] => lignes.filter((ligne) => !ligne.startsWith('!'));
  const [moins, plus] = [vieux.filter((ligne) => !neufs.includes(ligne)), neufs.filter((ligne) => !vieux.includes(ligne))];
  const dits: Dit[] = [];
  const montres = [...sans(moins).filter((ligne) => !sans(neufs).some((un) => couvre(un, ligne))), ...sauf(plus)];
  const caches = [...sans(plus).filter((ligne) => !sans(vieux).some((un) => couvre(un, ligne))), ...sauf(moins)];
  if (montres.length) {
    const prives = montres.some((ligne) => PRIVE.test(ligne));
    dits.push({ rang: prives ? 'attention' : 'normal', texte: `Ces fichiers pourront entrer dans l’historique du projet, et partir en ligne avec lui : ${liste(montres.map((ligne) => cite(ligne, 40)))}.${prives ? ' Ils peuvent contenir des mots de passe.' : ''}` });
  }
  if (caches.length) dits.push({ rang: 'normal', texte: `Ces fichiers n’entreront plus dans l’historique du projet, sauf s’ils y sont déjà : ${liste(caches.map((ligne) => cite(ligne, 40)))}.` });
  // Avec une exception (« !… »), l'ordre des lignes change ce qu'elles disent.
  const gardees = (lignes: string[], autres: string[]): string[] => lignes.filter((ligne) => autres.includes(ligne));
  if (!dits.length || ([...vieux, ...neufs].some((ligne) => ligne.startsWith('!')) && !pareil(gardees(vieux, neufs), gardees(neufs, vieux)))) dits.push(inconnu('l’ordre ou l’écriture de ces lignes'));
  return dits;
}

interface PaquetNet {
  nom: string;
  version: string | null;
  bloc: string;
}
/** Chaque `<PackageReference …>`, avec son contenu. Lu borne par borne : un fichier cassé ne fige rien. */
function paquetsNet(texte: string): PaquetNet[] {
  const tous: PaquetNet[] = [];
  for (const trouve of texte.matchAll(/<Package(?:Reference|Version)\b([^<>]{0,600})>/g)) {
    const attributs = trouve[1]!;
    const fin = trouve.index + trouve[0].length;
    const ferme = attributs.endsWith('/') ? -1 : texte.slice(fin, fin + 2_000).search(/<\/Package(?:Reference|Version)>/);
    const dedans = ferme < 0 ? '' : texte.slice(fin, fin + ferme);
    const nom = /\b(?:Include|Update)="([^"]+)"/.exec(attributs)?.[1];
    const numero = /\bVersion="([^"]*)"/.exec(attributs)?.[1] ?? /<Version>([^<]*)<\/Version>/.exec(dedans)?.[1];
    if (nom) tous.push({ nom, version: numero ?? null, bloc: trouve[0] + dedans });
  }
  return tous;
}
const COMMANDES_NET = /<(?:Exec|UsingTask)\b[^>]{0,2000}|<(?:Pre|Post)BuildEvent\b[^<]{0,2000}<?[^<]{0,2000}/g;

function direProjetNet(avant: string, apres: string): Dit[] {
  const [vieux, neufs] = [paquetsNet(avant), paquetsNet(apres)];
  const lire = (tous: PaquetNet[]): Objet => ({ dependencies: Object.fromEntries(tous.map(({ nom, version: numero }) => [nom, numero])) });
  const dits = direProgrammes(lire(vieux), lire(neufs));
  const commandes = (texte: string): string[] => (texte.match(COMMANDES_NET) ?? []).map((une) => une.replace(/\s+/g, ' '));
  const connues = commandes(avant);
  if (commandes(apres).some((une) => !connues.includes(une))) dits.unshift({ rang: 'attention', texte: 'Une commande se lancera toute seule quand on fabrique ce projet : regarde-la bien.' });
  // Ce qui reste une fois dit ce qui précède : les programmes ajoutés ou retirés, et le numéro de ceux qui restent.
  const reste = (texte: string, siens: PaquetNet[], autres: PaquetNet[]): string => {
    let nu = texte;
    for (const { nom, version: numero, bloc } of siens) {
      const seul = [siens, autres].every((tous) => tous.filter((un) => un.nom === nom).length <= 1);
      if (!autres.some((un) => un.nom === nom)) nu = nu.replace(bloc, '');
      else if (seul && numero !== null) nu = nu.replace(bloc, () => bloc.replace(numero, ''));
    }
    return nu.replace(/<\/Package(?:Reference|Version)>/g, '').replace(/\s+/g, '');
  };
  if (reste(avant, vieux, neufs) !== reste(apres, neufs, vieux)) dits.push(inconnu('le reste de ce fichier'));
  return dits;
}

const ESSAI = /(?<![\w.])(?:it|test)(?:\.\w+)*(?:\((?:[^()]|\([^()]*\)){0,2000}\))?\(\s*(['"`])((?:\\.|(?!\1)[^\\]){0,400})\1/g;
const MIS_DE_COTE = /(?<![\w.])(?:(?:it|test|describe)\.(?:skip|todo|only|skipIf|runIf)|x(?:it|describe))\b|\b(?:skip|todo|only):\s*(?:true|['"`])/g;
const sansRemarques = (texte: string): string => texte.replace(/^\s*\/\*[\s\S]*?\*\//gm, '').replace(/^\s*\/\/.*$/gm, '');
function direEssais(avantBrut: string, apresBrut: string): Dit[] {
  const [avant, apres] = [sansRemarques(avantBrut), sansRemarques(apresBrut)];
  const noms = (texte: string): string[] => [...texte.matchAll(ESSAI)].map(([, , nom]) => nom!);
  // Deux essais peuvent porter le même nom : ils se comptent.
  const enTrop = (les: string[], sur: string[]): string[] => {
    const reste = [...sur];
    return les.filter((nom) => {
      const place = reste.indexOf(nom);
      if (place >= 0) reste.splice(place, 1);
      return place < 0;
    });
  };
  const [retires, ajoutes] = [enTrop(noms(avant), noms(apres)), enTrop(noms(apres), noms(avant))];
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
  const cache = [avant, apres].some((texte) => texte !== null && masquerSecrets(texte) !== texte);
  let dits: Dit[];
  if (avant === null && apres === null) dits = [{ rang: 'inconnu', texte: 'Je n’arrive pas à montrer ce changement : dans le doute, refuse.' }];
  else if (apres === null) dits = direSuppression(chemin, avant!);
  else if (avant !== null && normal(avant) === normal(apres)) dits = [{ rang: 'normal', texte: avant === apres ? 'Rien ne change dans ce fichier.' : 'Seules les fins de ligne changent, pas le texte.' }];
  else if (avant !== null && normal(avant).trimEnd() === normal(apres).trimEnd()) dits = [{ rang: 'normal', texte: 'Seul un blanc à la fin du fichier change.' }];
  else {
    dits = lire(chemin, normal(avant ?? ''), normal(apres));
    if (avant === null) dits.unshift({ rang: 'normal', texte: 'Un nouveau fichier est créé.', court: 'nouveau fichier' });
    // Jamais une carte muette : ce qui n'a rien donné n'est pas expliqué.
    if (!dits.some(({ texte }) => texte !== 'Un nouveau fichier est créé.')) dits.push(inconnu('ce fichier'));
  }
  if (cache) dits.push({ rang: 'attention', texte: 'Ce fichier contient peut-être un mot de passe ou une clé : je le cache sur cette carte ([caché]).' });
  const attention = dits.filter(({ rang }) => rang === 'attention').map(({ texte }) => texte);
  const inconnus = dits.filter(({ rang }) => rang === 'inconnu').map(({ texte }) => texte);
  const normaux = dits.filter(({ rang }) => rang === 'normal');
  // Trop à dire : ce qui mérite attention et ce qui n'est pas expliqué restent entiers, le reste tient en une phrase.
  const serre = dits.length > PHRASES_MAX && normaux.length > 1;
  const reste = serre ? [`Il y a aussi : ${normaux.map(({ court, texte }) => court ?? texte.replace(/\.$/, '')).join(', ')}.`] : normaux.map(({ texte }) => texte);
  return { attention, phrases: [...reste, ...inconnus], replie: VERROU.test(chemin) };
}
