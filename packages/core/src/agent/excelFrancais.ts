/**
 * Les formules de tableur en français (tâche 04i). Mesuré le 28 décembre 2026 : le modèle de code écrit
 * `=SUMIF(A:A,"oui",B:B)` 13 fois sur 13, qu'un Excel en français ne reconnaît pas. Une règle traduit ce
 * qu'il a écrit : noms de fonctions, points-virgules, virgule décimale. Pur.
 */
const FRENCH: Readonly<Record<string, string>> = {
  SUM: 'SOMME', SUMIF: 'SOMME.SI', SUMIFS: 'SOMME.SI.ENS', SUMPRODUCT: 'SOMMEPROD', SUBTOTAL: 'SOUS.TOTAL',
  COUNT: 'NB', COUNTA: 'NBVAL', COUNTBLANK: 'NB.VIDE', COUNTIF: 'NB.SI', COUNTIFS: 'NB.SI.ENS',
  AVERAGE: 'MOYENNE', AVERAGEIF: 'MOYENNE.SI', AVERAGEIFS: 'MOYENNE.SI.ENS', MAXIFS: 'MAX.SI.ENS', MINIFS: 'MIN.SI.ENS', MEDIAN: 'MEDIANE',
  IF: 'SI', IFS: 'SI.CONDITIONS', IFERROR: 'SIERREUR', IFNA: 'SI.NON.DISP', SWITCH: 'SI.MULTIPLE', AND: 'ET', OR: 'OU', NOT: 'NON', TRUE: 'VRAI', FALSE: 'FAUX',
  VLOOKUP: 'RECHERCHEV', HLOOKUP: 'RECHERCHEH', XLOOKUP: 'RECHERCHEX', LOOKUP: 'RECHERCHE', MATCH: 'EQUIV', CHOOSE: 'CHOISIR', OFFSET: 'DECALER', ROW: 'LIGNE', ROWS: 'LIGNES', COLUMN: 'COLONNE', COLUMNS: 'COLONNES',
  FILTER: 'FILTRE', SORT: 'TRIER', SORTBY: 'TRIERPAR',
  ROUND: 'ARRONDI', ROUNDUP: 'ARRONDI.SUP', ROUNDDOWN: 'ARRONDI.INF', INT: 'ENT', TRUNC: 'TRONQUE', SQRT: 'RACINE', POWER: 'PUISSANCE', RAND: 'ALEA', RANDBETWEEN: 'ALEA.ENTRE.BORNES', LARGE: 'GRANDE.VALEUR', SMALL: 'PETITE.VALEUR', RANK: 'RANG',
  LEFT: 'GAUCHE', RIGHT: 'DROITE', MID: 'STXT', LEN: 'NBCAR', TRIM: 'SUPPRESPACE', UPPER: 'MAJUSCULE', LOWER: 'MINUSCULE', PROPER: 'NOMPROPRE', SUBSTITUTE: 'SUBSTITUE', REPLACE: 'REMPLACER', FIND: 'TROUVE', SEARCH: 'CHERCHE', TEXT: 'TEXTE', VALUE: 'CNUM', CONCATENATE: 'CONCATENER', TEXTJOIN: 'JOINDRE.TEXTE',
  TODAY: 'AUJOURDHUI', NOW: 'MAINTENANT', YEAR: 'ANNEE', MONTH: 'MOIS', DAY: 'JOUR', WEEKDAY: 'JOURSEM', EOMONTH: 'FIN.MOIS', EDATE: 'MOIS.DECALER', NETWORKDAYS: 'NB.JOURS.OUVRES',
  ISBLANK: 'ESTVIDE', ISNUMBER: 'ESTNUM', ISTEXT: 'ESTTEXTE', ISERROR: 'ESTERREUR',
};
/** Hors d'une formule, seuls les noms qui ne peuvent être que des fonctions sont traduits (« IF », « TEXT » non). */
const SURE_NAME = /(?<![\p{L}\d._])(?:SUMIFS?|SUMPRODUCT|COUNTIFS?|COUNTA|COUNTBLANK|AVERAGE(?:IFS?)?|IFERROR|IFNA|[VHX]LOOKUP|TEXTJOIN|CONCATENATE|MAXIFS|MINIFS)(?![\p{L}\d._(])/gu;
/** Une formule commence par « = », ou directement par un nom de fonction et sa parenthèse. */
const START = /(?<![\p{L}\d.<>!=])(?:=(?=[^\s=>])|= (?=[A-Z]{2,}\()|(?=[A-Z][A-Z.]+\())/gu;

interface Piece {
  text: string;
  quoted: boolean;
}

/** Le texte d'une formule, coupé en morceaux entre guillemets et hors guillemets. */
function pieces(formula: string): Piece[] {
  return formula.split(/("[^"\n]*")/u).filter(Boolean).map((text) => ({ text, quoted: text.length > 1 && text.startsWith('"') && text.endsWith('"') }));
}

/** Où finit la formule qui commence en `from` : la parenthèse qui ferme le dernier appel, et ce qui s'y colle. */
function endOf(text: string, from: number): number {
  let depth = 0;
  let quoted = false;
  let end = from;
  for (let index = from; index < text.length; index += 1) {
    const char = text[index]!;
    if (char === '"') quoted = !quoted;
    else if (!quoted && char === '(') depth += 1;
    else if (!quoted && char === ')') {
      depth -= 1;
      if (depth < 0) break;
      if (depth === 0) end = index + 1;
    } else if (!quoted && (char === '`' || (char === '\n' && depth === 0))) break;
    // Après un appel fermé, la formule continue seulement par une opération (« )/2 », « )*SUM( »).
    if (depth === 0 && !quoted && end > from && index >= end && !/[\s\d.,+\-*/&<>=^%$A-Z:"]/u.test(char)) break;
  }
  if (depth > 0 || end === from) return from;
  const tail = /^(?:\s*[+\-*/&^<>=]+\s*(?:\$?[A-Z]{1,3}\$?\d+|\d+(?:[.,]\d+)?|"[^"\n]*"))+/u.exec(text.slice(end));
  return end + (tail?.[0].length ?? 0);
}

function translate(formula: string): string {
  const parts = pieces(formula);
  const bare = parts.filter((part) => !part.quoted).map((part) => part.text).join('');
  // Déjà des points-virgules : une virgule y est décimale, rien d'autre à changer que les noms.
  const commas = !bare.includes(';');
  return parts
    .map((part) => {
      if (part.quoted) return part.text;
      let text = part.text;
      if (commas) text = text.replace(/,[ ]?/gu, ';').replace(/(?<![\p{L}\d$])(\d+)\.(\d+)(?!\d*[\p{L}(])/gu, '$1,$2');
      return text
        .replace(/(?<![\p{L}\d._])([A-Z]+)(?=\()/gu, (name) => FRENCH[name] ?? name)
        .replace(/(?<![\p{L}\d._])(TRUE|FALSE)(?![\p{L}\d._(])/gu, (name) => FRENCH[name]!);
    })
    .join('');
}

/** La réponse, avec ses formules écrites pour un Excel en français. Une ligne qui parle d'anglais reste telle quelle. */
export function frenchFormulas(reply: string): string {
  const lines = reply.split('\n');
  const kept = new Set(lines.flatMap((line, index) => (/anglais|english/iu.test(line) ? [index] : [])));
  const chunks: string[] = [];
  let open: string[] = [];
  const flush = (): void => {
    if (open.length) chunks.push(translateText(open.join('\n')));
    open = [];
  };
  lines.forEach((line, index) => {
    if (!kept.has(index)) return void open.push(line);
    flush();
    chunks.push(line);
  });
  flush();
  return chunks.join('\n');
}

function translateText(text: string): string {
  let out = '';
  let at = 0;
  for (const match of text.matchAll(START)) {
    if (match.index < at) continue;
    const end = endOf(text, match.index);
    if (end === match.index) continue;
    out += names(text.slice(at, match.index)) + translate(text.slice(match.index, end));
    at = end;
  }
  return out + names(text.slice(at));
}

const names = (prose: string): string => prose.replace(SURE_NAME, (name) => FRENCH[name] ?? name);

const SHEET_ONLY = /(?<!\p{L})(?:anglais|english|google|sheets|libreoffice|vba|macros?|python|javascript|typescript|sql|regex|regexp|expressions? r[ée]guli[èe]res?|power ?(?:query|bi)|dax|scripts?)(?!\p{L})/iu;

/** Une formule pour Excel, en français : pas « en anglais », pas Google Sheets, pas une macro ni une regex. */
export function wantsFrenchFormulas(request: string, before: readonly string[] = []): boolean {
  if (SHEET_ONLY.test(request)) return false;
  const last = before.at(-1) ?? '';
  // « Et quand c'est non ? » suit la demande d'avant, langue comprise.
  return /(?<!\p{L})(?:excel|formules?|colonnes?|cellules?|tableurs?|recherche[vhx])(?!\p{L})/iu.test(request) || (last !== '' && wantsFrenchFormulas(last));
}

export const FRENCH_FORMULA_NOTE =
  'L’Excel de l’utilisateur est en français : écris la formule avec les noms français (SOMME.SI, NB.SI, MOYENNE, SI, RECHERCHEV…) et des points-virgules, dans un bloc de code. Une seule version, en français.';
