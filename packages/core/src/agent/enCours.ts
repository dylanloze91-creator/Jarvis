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
/**
 * Carte 04n, seconde façon (mesure du testeur : la Conversation reçoit « c'est cuit, plus la peine » et n'a pas
 * l'outil ; relire ses réponses ne rattrapait que les tournures prévues). Quand une seule chose est en cours et que
 * le tri choisit la Conversation pour une phrase courte qui n'est ni une question ni une politesse, le tour va à
 * l'équipe qui tient cette chose : elle a l'outil, et sait aussi répondre d'une phrase. Deux choses en cours : on ne
 * choisit pas à sa place, le tri reste maître.
 */
export function equipeDeCeQuiTourne(now: EnCours, said: string, politesse: (text: string) => boolean): 'musique' | 'quotidien' | null {
  const timers = (now.minuteurs ?? []).length > 0;
  if (Boolean(now.musique) === timers) return null;
  const text = said.trim();
  if (!text || text.split(/\s+/u).length > 12 || QUESTION.test(text) || politesse(text)) return null;
  return timers ? 'quotidien' : 'musique';
}
/** Dit à l'équipe qui reçoit le tour à la place de la Conversation : agir seulement si la phrase le demande. */
export const EN_COURS_PEUT_ETRE =
  'Cette phrase ne demande peut-être rien sur ce qui est en cours. Si elle dit clairement que ce n’est plus utile (« c’est prêt », « plus la peine », « j’ai fini »), arrête-le avec ton outil. Si tu doutes, pose la question en une phrase (« J’arrête le minuteur ? »). Sinon, réponds simplement, sans rien toucher.';
