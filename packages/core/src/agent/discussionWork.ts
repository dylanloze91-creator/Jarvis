/**
 * La fiche de travail d'une discussion : la pièce 3D ou l'image dont on parle, avec les mots de l'utilisateur.
 *
 * Le contexte du modèle est court : après quelques retouches, la demande de départ n'y est plus, ou elle
 * n'est plus qu'une ligne du résumé. Cette fiche est relue à chaque tour dans la discussion enregistrée,
 * à partir des outils qui ont vraiment réussi. Aucun modèle ne l'écrit, rien n'y est résumé. Pur.
 */
import type { ChatMessage } from '../types.js';
import { exchangesOf } from '../history/budget.js';
import type { OrchestraTeam } from './orchestraTeams.js';

export const DISCUSSION_WORK_MAX = 1_900;
const MAX_CHANGES = 8;

const oneLine = (text: string, max: number): string => {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > max ? `${flat.slice(0, max - 1).trimEnd()}…` : flat;
};

/** Ces outils lisent ou contrôlent : la pièce ne change pas. */
const CAO_READS = new Set(['cao_catalogue', 'cao_lire_dimensions', 'cao_verifier_piece']);
const IMAGE_TOOLS = new Set(['generer_image', 'image_refaire']);

interface Exchange {
  said: string;
  tools: Array<{ name: string; content: string }>;
  /** Image faite en mode direct : son contenu n'est jamais redonné au modèle, mais elle remplace la précédente. */
  direct: boolean;
  /** L'atelier 3D a répondu : la pièce en cours est la sienne, plus celle des outils 3D. */
  atelier: boolean;
}

function readable(history: readonly ChatMessage[]): Exchange[] {
  return exchangesOf(history.filter((message) => !message.private)).map((exchange) => {
    const direct = exchange.some((message) => message.direct);
    return {
      said: direct ? '' : (exchange.find((message) => message.role === 'user')?.content ?? ''),
      tools: direct
        ? []
        : exchange
            .filter((message) => message.role === 'tool' && message.toolStatus === 'ok')
            .map((message) => ({ name: message.toolName ?? '', content: message.content })),
      direct,
      atelier: exchange.some((message) => message.atelier),
    };
  });
}

function changesBlock(changes: readonly string[]): string {
  const hidden = changes.length - MAX_CHANGES;
  const shown = changes.slice(-MAX_CHANGES).map((said) => `- « ${oneLine(said, 90)} »`);
  return [hidden > 0 ? `Changements faits ensuite (${hidden} plus anciens non montrés) :` : 'Changements faits ensuite :', ...shown].join('\n');
}

function pieceSheet(exchanges: readonly Exchange[]): string {
  let start = '';
  /** Un élément par changement réussi, avec la phrase qui l'a demandé : « annule » n'en défait qu'un. */
  let done: string[] = [];
  let undone: string[] = [];
  let state = '';
  let found = false;
  for (const { said, tools, atelier } of exchanges) {
    if (atelier) found = false;
    for (const { name, content } of tools) {
      if (!name.startsWith('cao_')) continue;
      const size = /Pièce : [^\n]{1,80}?mm \([^)\n]*\)/u.exec(content)?.[0];
      if (size) state = size;
      if (name === 'cao_creer_piece') {
        found = true;
        start = said;
        done = [];
        undone = [];
        state = size ?? '';
      } else if (name === 'cao_annuler') {
        const last = done.pop();
        if (last !== undefined) undone.push(last);
      } else if (name === 'cao_retablir') {
        const back = undone.pop();
        if (back !== undefined) done.push(back);
      } else if (!CAO_READS.has(name) && name !== 'cao_finaliser_piece') {
        done.push(said);
        undone = [];
      }
    }
  }
  const changes = done.filter((said, index) => said !== start && said !== done[index - 1]);
  if (!found) return '';
  return [
    'PIÈCE 3D EN COURS DANS CETTE DISCUSSION :',
    `Demande de départ : « ${oneLine(start, 300)} »`,
    ...(changes.length ? [changesBlock(changes)] : []),
    ...(state ? [`Dernier état connu : ${state}`] : []),
    'Une demande courte (« agrandis-la », « plus fin ») change cette pièce : garde tout le reste. Lis ses cotes avec cao_lire_dimensions plutôt que de les deviner. Si l’outil dit qu’aucune pièce n’est en cours, redessine-la d’après cette fiche avant de la changer.',
  ].join('\n');
}

function imageSheet(exchanges: readonly Exchange[]): string {
  let start = '';
  let changes: string[] = [];
  for (const { said, tools, direct } of exchanges) {
    if (direct) start = '';
    const made = tools.filter((tool) => IMAGE_TOOLS.has(tool.name)).at(-1);
    if (!made) continue;
    if (made.name === 'generer_image') {
      start = said;
      changes = [];
    } else if (start) changes.push(said);
  }
  if (!start) return '';
  return [
    'DERNIÈRE IMAGE DE CETTE DISCUSSION :',
    `Demande de départ : « ${oneLine(start, 300)} »`,
    ...(changes.length ? [changesBlock(changes)] : []),
    'Un changement demandé (« le toit en jaune ») part de cette image et garde le reste : image_refaire.',
  ].join('\n');
}

/** La fiche de l'équipe pour ce tour ; vide quand il n'y a rien en cours. `history` : sans la phrase du tour. */
export function discussionWork(history: readonly ChatMessage[], team: OrchestraTeam): string {
  if (team !== 'tete' && team !== 'images') return '';
  const exchanges = readable(history);
  const sheet = team === 'tete' ? pieceSheet(exchanges) : imageSheet(exchanges);
  return sheet.slice(0, DISCUSSION_WORK_MAX);
}
