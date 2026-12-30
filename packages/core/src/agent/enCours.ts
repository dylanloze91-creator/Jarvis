import { whichTimer, type RunningTimer } from '../pensebete/lecture.js';
import type { AgentEvent } from './agent.js';

/**
 * Carte 04n — ce qui est en cours au moment de la phrase : de la musique, un minuteur, une pièce 3D à l'écran.
 *
 * La cause du défaut : ni le tri ni l'équipe ne savaient ce qui était en cours. « Coupe », « enlève-le », « elle est
 * trop grande » ne nomment rien ; le tri les envoyait au hasard, et l'équipe répondait « je n'ai pas accès ».
 * Ici, on ne devine pas la phrase par des règles : on **dit** au tri et à l'équipe ce qui est en cours, en une ligne
 * chacun. Rien n'est ajouté quand rien n'est en cours : les consignes sont alors celles d'avant, à la lettre.
 */
export interface EnCours {
  /** De la musique vient d'être pilotée dans cette discussion. */
  musique?: boolean;
  /** Les minuteurs qui tournent, tels qu'on les dit (« minuteur de 10 minutes, encore 4 minutes »). */
  minuteurs?: readonly string[];
  /** Une pièce 3D est à l'écran. */
  piece?: boolean;
}

function choses(now: EnCours): string[] {
  const out: string[] = [];
  if (now.musique) out.push('de la musique joue (équipe musique)');
  const timers = now.minuteurs ?? [];
  if (timers.length === 1) out.push(`un minuteur tourne : ${timers[0]} (équipe quotidien)`);
  else if (timers.length > 1) out.push(`${timers.length} minuteurs tournent : ${timers.slice(0, 4).join(' ; ')} (équipe quotidien)`);
  // « 90 cm » dit pour une pièce de 90 mm (mesure du testeur) : l'unité est donnée.
  if (now.piece) out.push('une pièce 3D est à l’écran (ses cotes sont en millimètres, jamais en centimètres)');
  return out;
}

/** Les lignes ajoutées à la consigne du tri. Vide : rien n'est en cours. */
export function enCoursPourLeTri(now: EnCours): string[] {
  const things = choses(now);
  if (things.length === 0) return [];
  return [
    `En ce moment : ${things.join(' ; ')}.`,
    'Une phrase qui ne nomme pas ce dont elle parle (« arrête », « retire-le », « j’en ai marre de celui-là », « il est trop petit ») parle de ce qui est en cours : choisis son équipe. Une phrase qui nomme autre chose va à l’équipe de cette autre chose.',
  ];
}

/** La note pour l'équipe qui répond. `undefined` : rien n'est en cours. */
export function enCoursNote(now: EnCours): string | undefined {
  const things = choses(now);
  if (things.length === 0) return undefined;
  return `CE QUI EST EN COURS : ${things.join(' ; ')}. Si la phrase ne nomme pas ce dont elle parle, elle parle de ça : agis dessus avec tes outils, ou demande la précision qui manque. Ne dis jamais « arrêté », « coupé », « enlevé » ou « fait » sans avoir appelé l’outil.`;
}

const QUESTION = /\?\s*$|^(?:est[- ]ce|qu['’ ]|que |quel|quoi|combien|pourquoi|comment|ou |où |qui |quand |c['’]est quoi|tu (?:sais|peux|connais|crois|penses|as|es) |raconte|explique|parle[- ]moi|dis[- ]moi)/iu;
/** Une phrase courte qui n'est ni une question ni une politesse : elle peut parler de ce qui tourne sans le nommer. */
export function phraseSansDemande(said: string, politesse: (text: string) => boolean): boolean {
  const text = said.trim();
  return Boolean(text) && text.split(/\s+/u).length <= 12 && !QUESTION.test(text) && !politesse(text);
}

/**
 * Troisième retour sur « fait » dit d'un minuteur qui tourne (« Voilà, plus de minuteur. », « Posé. ») : relire les
 * mots de la réponse pour la corriger ne finit jamais, il y a toujours une tournure de plus. Ici on lit le carnet : à
 * la fin d'un tour sur une phrase qui ne demandait rien de précis, si les mêmes minuteurs tournent encore, que
 * l'équipe n'a pas posé de question et que sa réponse peut laisser croire que c'est réglé, Jarvis ajoute ce qui est
 * vrai. Le filet est large exprès : pris à tort, il n'ajoute qu'une phrase vraie.
 */
export function tourneToujours(timers: readonly string[]): string {
  if (timers.length !== 1) return `Les ${timers.length} minuteurs tournent toujours.`;
  return `Le ${timers[0]!.split(',')[0]!.trim()} tourne toujours.`;
}

/** Oui de Dylan, 30/12 : au lieu de seulement le dire, il demande. Rien n'est arrêté avant la réponse. */
export function demandeArret(timers: readonly RunningTimer[]): string {
  return timers.length === 1 ? 'Je l’arrête ?' : whichTimer(timers);
}
const DIT_DEJA = /tourne(?:nt)? (?:toujours|encore)|toujours en cours/iu;
/** L'équipe a déjà demandé elle-même d'arrêter le minuteur : « oui » y répond. « Je l'arrête ou je le relance ? » n'est pas un oui ou non. */
const DEMANDE_DEJA = /(?:arr[êe]t|coup|annul|stopp|enl[èe]v|retir|supprim)[^.?!]*minuteur[^.?!]*\?\s*$/iu;
/** Quelque chose qu'on minute est fini, sans aucun doute : même une réponse à côté ne fait pas oublier le minuteur. */
const FINI = /(?:^|[^\p{L}])(?:cuite?s?|pr[êe]te?s?|(?:plus|pas) la peine|plus besoin|sert plus)(?!\p{L})/iu;
export const ditFini = (said: string): boolean => FINI.test(said.replace(/[’]/g, "'"));
/** Peut laisser croire que c'est réglé : nomme le minuteur, ou a un mot de fin ou d'accord. */
const PEUT_TROMPER =
  /minuteur|chrono|compte à rebours|décompte|sonner|annul|arr[êe]t|stopp|coup[ée]|supprim|retir|enlev|termin|fini|fait|pos[ée]|r[ée]gl[ée]|effac|plus (?:de|d'|aucun|rien|besoin)|tout (?:bon|est|de suite)|c'est (?:bon|parti)|ça y est|voilà|parfait|entendu|d'accord|compris|noté|occupe|charge|très bien|bien sûr|ok(?!\p{L})/iu;
/** La phrase de l'utilisateur peut dire que c'est fini : second filet, pour une réponse qu'aucun mot ne trahit. */
const DIT_PEUT_ETRE_FINI = /cuit|pr[êe]t|(?:plus|pas) la peine|plus besoin|fini|termin|sorti|c'est bon|laisse|tant pis|trop tard|inutile|sert plus|arr[êe]t|stop|assez|ça suffit/iu;
export const peutDireFini = (said: string): boolean => DIT_PEUT_ETRE_FINI.test(said.replace(/[’]/g, "'"));
export function peutLaisserCroire(reply: string): boolean {
  const text = reply.replace(/[’]/g, "'").trim();
  // Vérificateur, 30/12 : « Elle est belle. » recevait la phrase parce qu'elle est courte. Courte ne veut rien dire.
  return !text || PEUT_TROMPER.test(text);
}
export interface Suite {
  /** Les minuteurs qui tournent encore, les mêmes qu'au début du tour ; `null` : il n'y a rien à dire. */
  encore: () => Promise<readonly RunningTimer[] | null>;
  /** La question vient d'être posée : la prochaine phrase peut y répondre. */
  demande: (timers: readonly RunningTimer[]) => void;
  /** La phrase de l'utilisateur peut dire que c'est fini : la réponse n'a pas à le laisser croire. */
  peutEtreFini: boolean;
  /** Elle le dit sans aucun doute : même une réponse à côté, avec sa propre question, ne suffit pas. */
  fini: boolean;
}

function ceQuiManque(said: string, timers: readonly RunningTimer[]): string {
  // L'équipe l'a dit elle-même : il ne manque que la question.
  if (DIT_DEJA.test(said)) return demandeArret(timers);
  return `${tourneToujours(timers.map((timer) => timer.name))} ${demandeArret(timers)}`;
}

export async function* direCeQuiTourne(run: AsyncGenerator<AgentEvent>, suite: Suite): AsyncGenerator<AgentEvent> {
  let held: Extract<AgentEvent, { type: 'assistant_message' }> | null = null;
  for await (const event of run) {
    if (held && event.type === 'done') {
      const said = held.message.content;
      const already = DEMANDE_DEJA.test(said);
      const says = already || (/\?/u.test(said) ? suite.fini && !/minuteur|lequel/iu.test(said) : suite.peutEtreFini || (!DIT_DEJA.test(said) && peutLaisserCroire(said)));
      const timers = says ? await suite.encore().catch(() => null) : null;
      if (timers?.length) {
        if (!already || timers.length === 1) suite.demande(timers);
        if (!already) {
          const tail = ceQuiManque(said, timers);
          yield { type: 'assistant_delta', delta: `${said.trim() ? ' ' : ''}${tail}` };
          held = { ...held, message: { ...held.message, content: `${said.trimEnd()}${said.trim() ? ' ' : ''}${tail}` } };
        }
      }
    }
    if (held) yield held;
    held = null;
    if (event.type === 'assistant_message' && !event.message.toolCalls?.length) held = event;
    else yield event;
  }
  if (held) yield held;
}
