/**
 * Carte 09e, point 2 — le tri du soir de la boîte à idées. Pur, sans Electron.
 *
 * Un modèle (la tête, Qwen 4) lit les idées neuves et **propose**, pour chacune : un projet, un titre court, et
 * l'idée qu'elle redit s'il y en a une. Il ne décide de rien : le texte d'origine n'est jamais changé, aucune idée
 * n'est supprimée ni réunie, et c'est l'utilisateur qui choisit ensuite (garder, écarter, donner à l'équipe).
 *
 * Le code relit la réponse et ne garde que ce qu'il peut vérifier : un numéro de la liste, un titre court d'une
 * ligne, un projet court, un doublon qui désigne une **autre** idée de la liste. Une réponse illisible ne donne
 * rien, jamais une proposition devinée.
 */
import type { Idee } from './idees.js';

export interface PropositionTri {
  /** Un titre court, proposé. Le texte de l'idée reste celui qui a été dit. */
  titre: string;
  /** Le projet proposé. `null` : aucun, ou l'idée en portait déjà un. */
  projet: string | null;
  /** L'idée (son `id`) que celle-ci redit. `null` : aucune. */
  doublonDe: string | null;
}

/** Au plus tant d'idées par question : la réponse tient largement dans sa limite, le reste passe à la question suivante. */
export const TRI_MAX_IDEES = 15;
const TITRE_MAX = 60;
const PROJET_MAX = 30;

export const TRI_SYSTEM_PROMPT = [
  'Tu ranges des idées notées à la volée par une personne. Tu proposes, tu ne décides rien.',
  'Pour chaque idée de la liste, donne :',
  '- "n" : son numéro dans la liste ;',
  '- "titre" : un titre de six mots au plus, avec ses mots à elle ;',
  '- "projet" : le projet dont elle parle, en un ou deux mots (un de ceux déjà connus si l’un convient), ou null si aucun ne se voit ;',
  '- "comme" : le numéro d’une autre idée de la liste qui dit la même chose, ou null.',
  'Ne change pas le texte des idées, n’en invente pas, n’en retire pas.',
  'Réponds seulement par un tableau JSON, sans phrase autour : [{"n":1,"titre":"…","projet":null,"comme":null}]',
].join('\n');

/** La liste numérotée donnée au modèle. Une idée sur une ligne, coupée à 400 caractères. */
export function triUserPrompt(idees: readonly Idee[], projetsConnus: readonly string[] = []): string {
  const lignes = idees.slice(0, TRI_MAX_IDEES).map((idee, index) => {
    const texte = idee.texte.replace(/\s+/gu, ' ').trim().slice(0, 400);
    return `${index + 1}. ${idee.projet ? `(projet déjà dit : ${idee.projet}) ` : ''}${texte}`;
  });
  const connus = [...new Set(projetsConnus.map((one) => one.trim()).filter(Boolean))].slice(0, 20);
  return `${connus.length ? `Projets déjà connus : ${connus.join(', ')}.\n\n` : ''}Idées :\n${lignes.join('\n')}`;
}

function uneLigne(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null;
  const text = value.replace(/\s+/gu, ' ').trim();
  return text && text.length <= max ? text : null;
}

/** Le premier tableau JSON de la réponse (un modèle l'entoure parfois de ``` ou d'une phrase). */
function tableau(reply: string): unknown[] | null {
  const start = reply.indexOf('[');
  if (start < 0) return null;
  const end = reply.lastIndexOf(']');
  if (end > start) {
    try {
      const data: unknown = JSON.parse(reply.slice(start, end + 1));
      if (Array.isArray(data)) return data;
    } catch {
      // Coupée ou abîmée : les lignes entières sont reprises une à une, ci-dessous.
    }
  }
  // Une réponse coupée avant la fin : les objets complets valent quand même (aucun n'en contient un autre).
  const lignes: unknown[] = [];
  for (const [objet] of reply.slice(start).matchAll(/\{[^{}]*\}/gu)) {
    try {
      lignes.push(JSON.parse(objet));
    } catch {
      // Une ligne illisible ne fait pas tomber les autres.
    }
  }
  return lignes.length > 0 ? lignes : null;
}

/**
 * Lit la réponse du modèle pour les idées données (dans l'ordre de `triUserPrompt`). Rend, par `id`, ce qui a pu
 * être vérifié ; une ligne douteuse est ignorée, les autres restent. `null` : réponse illisible, rien à garder.
 */
export function lireTri(reply: string, idees: readonly Idee[]): Map<string, PropositionTri> | null {
  const lignes = tableau(reply);
  if (!lignes) return null;
  const liste = idees.slice(0, TRI_MAX_IDEES);
  const lus = new Map<number, { titre: string; projet: string | null; comme: number | null }>();
  for (const ligne of lignes) {
    if (!ligne || typeof ligne !== 'object' || Array.isArray(ligne)) continue;
    const { n, titre, projet, comme } = ligne as Record<string, unknown>;
    if (typeof n !== 'number' || !Number.isInteger(n) || n < 1 || n > liste.length || lus.has(n)) continue;
    const court = uneLigne(titre, TITRE_MAX);
    if (!court) continue;
    const autre = typeof comme === 'number' && Number.isInteger(comme) && comme >= 1 && comme <= liste.length && comme !== n ? comme : null;
    lus.set(n, { titre: court, projet: uneLigne(projet, PROJET_MAX), comme: autre });
  }
  const out = new Map<string, PropositionTri>();
  for (const [n, lu] of lus) {
    const idee = liste[n - 1]!;
    // « 2 comme 3 » et « 3 comme 2 » : la plus ancienne des deux reste l'originale, l'autre est son doublon.
    // Une chaîne (3 comme 2, 2 comme 1) est suivie jusqu'au bout ; une boucle ne désigne personne.
    let racine = lu.comme;
    const vus = new Set<number>([n]);
    while (racine !== null && !vus.has(racine) && lus.get(racine)?.comme) {
      vus.add(racine);
      racine = lus.get(racine)!.comme;
    }
    const boucle = racine !== null && vus.has(racine);
    const original = racine !== null && !boucle ? liste[racine - 1]! : boucle ? [...vus].map((one) => liste[one - 1]!).sort((a, b) => a.date.localeCompare(b.date))[0]! : null;
    out.set(idee.id, {
      titre: lu.titre,
      // Un projet dit par l'utilisateur ne se propose pas à nouveau.
      projet: idee.projet ? null : lu.projet,
      doublonDe: original && original.id !== idee.id ? original.id : null,
    });
  }
  return out.size > 0 ? out : null;
}
