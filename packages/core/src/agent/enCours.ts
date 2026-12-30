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
/**
 * L'équipe a demandé elle-même, à la fin, si elle arrête le minuteur : « oui » y répond. Pas « je ne l'arrête pas,
 * c'est ça ? » ni « je l'arrête ou je le prolonge ? », où un « oui » veut dire autre chose.
 */
function demandeDeja(said: string): boolean {
  const last = /[^.?!]*\?\s*$/u.exec(said.replace(/[’]/g, "'"))?.[0] ?? '';
  return (
    // C'est le minuteur lui-même qu'on arrête : pas « je retire deux minutes au minuteur ? ».
    /(?<!\p{L})(?:arr[êe]ter?|couper?|annuler?|stopper?|enl[èe]ver?|retirer?|supprimer?) (?:donc |bien |aussi |plut[ôo]t )?(?:le|ce|ton|votre) minuteur(?!\p{L})/iu.test(last) &&
    !/(?<!\p{L})(?:ou|pas|jamais|ne)(?!\p{L})|(?<!\p{L})n'/iu.test(last)
  );
}
/**
 * La phrase dit que ce qu'on minute est fini. C'est la seule façon de faire poser « Je l'arrête ? » : une question
 * posée à tort ferait d'un « ok » dit pour autre chose l'arrêt du minuteur. Ailleurs, Jarvis dit seulement ce qui est vrai.
 */
const FINI =
  /(?<!\p{L})(?:cuite?s?|pr[êe]te?s?(?! pour )(?! [àa] (?!manger|table|servir|d[ée]guster|sortir))|(?:plus|pas) la peine|plus besoin(?! d)|sert plus|sortie?s? (?:\p{L}+ ){0,4}du four|cuisson (?:est )?(?:finie|termin[ée]e)|fini de cuire|c'est (?:fini|termin[ée]|trop tard)(?=\s*(?:[.,!…]|$)))(?!\p{L})/iu;
/** « Pas encore cuit », « presque prêt », « quand c'est prêt », « je suis prêt », « mon prêt » : rien n'est fini. */
const PAS_FINI =
  /(?<!\p{L})(?:(?:pas|presque|bient[ôo]t|jamais)(?: \p{L}+){0,3} (?:cuit|pr[êe]t)|(?:rien|aucune?|personne)(?: \p{L}+)? n'(?:est|a)|(?:je suis|j'[ée]tais|tu es|t'es|on est|nous sommes|vous [êe]tes|soyez|sois) (?:\p{L}+ )?pr[êe]t|(?:un|le|mon|ton|son|ce|du|au) pr[êe]t|(?:jambon|terre) cuite?|(?:quand|d[èe]s que|si|avant que|sera|seront|serait)(?!\p{L}))/iu;
export function ditFini(said: string): boolean {
  const text = said.replace(/[’]/g, "'");
  const found = FINI.exec(text);
  // Ce qui suit ne compte pas : « c'est cuit, viens quand tu veux ».
  return found !== null && !PAS_FINI.test(text.slice(0, found.index + found[0].length));
}
/** Peut laisser croire que c'est réglé : nomme le minuteur, ou a un mot de fin ou d'accord. */
const PEUT_TROMPER =
  /minuteur|chrono|compte à rebours|décompte|sonner|annul|arr[êe]t|stopp|coup[ée]|supprim|retir|enlev|termin|fini|fait|pos[ée]|r[ée]gl[ée]|effac|plus (?:de|d'|aucun|rien|besoin)|tout (?:bon|est|de suite)|c'est (?:bon|parti)|ça y est|voilà|parfait|entendu|d'accord|compris|noté|occupe|charge|très bien|bien sûr|ok(?!\p{L})/iu;
/** La phrase de l'utilisateur peut dire que c'est fini : second filet, pour une réponse qu'aucun mot ne trahit. */
const DIT_PEUT_ETRE_FINI = /(?<!\p{L})(?:cuite?s?|pr[êe]te?s?|(?:plus|pas) la peine|plus besoin|finie?s?|termin[ée]e?s?|sortie?s?|c'est bon|laisse|tant pis|trop tard|inutile|sert plus|arr[êe]te[rz]?|stop|assez|ça suffit)(?!\p{L})/iu;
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
  /** Elle le dit clairement : Jarvis demande s'il arrête le minuteur, au lieu de dire seulement qu'il tourne. */
  fini: boolean;
}

/** Ce qui s'ajoute à la réponse, et si la prochaine phrase peut y répondre. */
function ceQuiManque(said: string, fini: boolean, timers: readonly RunningTimer[]): { tail: string; asks: boolean } {
  const vrai = tourneToujours(timers.map((timer) => timer.name));
  // Une seule question à la fois : si l'équipe vient d'en poser une, « oui » est pour elle, jamais pour le minuteur.
  if (/\?/u.test(said)) return { tail: `${vrai} Dis « arrête le minuteur » pour l’arrêter.`, asks: false };
  if (!fini) return { tail: vrai, asks: false };
  return { tail: DIT_DEJA.test(said) ? demandeArret(timers) : `${vrai} ${demandeArret(timers)}`, asks: true };
}

export async function* direCeQuiTourne(run: AsyncGenerator<AgentEvent>, suite: Suite): AsyncGenerator<AgentEvent> {
  let held: Extract<AgentEvent, { type: 'assistant_message' }> | null = null;
  for await (const event of run) {
    if (held && event.type === 'done') {
      const said = held.message.content;
      const already = demandeDeja(said);
      const says = already || (/\?/u.test(said) ? suite.fini && !/minuteur|lequel/iu.test(said) : suite.fini || (!DIT_DEJA.test(said) && (suite.peutEtreFini || peutLaisserCroire(said))));
      const timers = says ? await suite.encore().catch(() => null) : null;
      if (timers?.length) {
        const { tail, asks } = ceQuiManque(said, suite.fini, timers);
        if (already ? timers.length === 1 : asks) suite.demande(timers);
        if (!already) {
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
