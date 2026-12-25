/**
 * Le tour des équipes dans le banc, comme la session de Jarvis depuis le 24 décembre 2026
 * (mission « outils manquants ») :
 *
 * - chaque équipe voit ses outils regroupés (`memoire_chercher`, `fichiers_trouver`…) à la place des
 *   outils trop proches ; l'outil simulé qui s'exécute garde son nom d'origine (`search_files`…), si
 *   bien que les attentes des anciennes demandes n'ont pas changé ;
 * - chaque équipe a le filet de sécurité : `changer_de_famille` (la même phrase est rejouée dans
 *   l'équipe nommée, une seule fois par tour ; au second changement l'équipe Conversation finit
 *   honnêtement, sans outil) et `demander_precision` (la question est posée, la demande attend) ;
 * - la réponse à une question complète la phrase d'origine, rejouée dans la même équipe.
 *
 * Tout est monté par les mêmes fonctions du cœur que la session (`teamTurnSetup`, `hopNote`,
 * `runWithSafetyNet`, `precisionPending`, `resolveClarification`). Aucun modèle ici : l'appelant
 * donne l'agent de chaque équipe (`creerAgent`) — le vrai modèle dans `banc.mjs`, un modèle scripté
 * dans `outils.test.mjs`.
 */

/** La consigne d'une équipe pour une étape du tour (le banc parle comme à la voix). */
export function consigneEquipe(core, { saut, depart, montage, noteDepart = '' }) {
  const equipe = saut.team;
  // L'équipe Mémoire reçoit le mode d'emploi de ses trois outils, comme dans la session.
  const memoire = equipe === 'memoire' ? `\n\n${core.TEAM_MEMORY_PROMPT}` : '';
  const base = `${core.withVoiceOriginNotice(core.orchestraBasePrompt(''), 'voice')}${memoire}`;
  const filet = montage.safetyNetNote ? `\n\n${montage.safetyNetNote}` : '';
  const etape = saut.index === 0 ? noteDepart : core.hopNote(saut, depart);
  return `${base}\n\n${core.teamPrompt(equipe, null, core.clockLinePrompt(new Date()))}${filet}${etape ? `\n\n${etape}` : ''}`;
}

/**
 * Joue une demande dans une équipe, avec le filet de sécurité.
 *
 * @param core     `@jarvis/core` construit
 * @param options.depart     l'équipe choisie par le tri (ou imposée par la demande)
 * @param options.equipes    les équipes disponibles
 * @param options.outils     le gestionnaire des outils simulés (noms d'origine)
 * @param options.texte      la demande
 * @param options.echange    `[question, réponse]` : l'échange juste avant, s'il compte pour la demande
 * @param options.creerAgent `({ equipe, saut, montage, consigne, ordre }) => Agent` ; `ordre` va dans
 *                           l'option `directOrder` de l'agent
 * @param options.ordre      l'ordre évident de la phrase (`core.orderForTurn`, lot 3c) : l'outil est
 *                           appelé par la règle, et sa phrase est la réponse, sans modèle
 * @param options.raconte    l'utilisateur raconte, il ne demande rien (`core.onlyTells`) : la Conversation, sans outil
 * @param options.noteDepart consigne en plus pour l'équipe de départ (demande qu'aucune équipe ne sait faire)
 * @param options.signal     arrêt du tour
 * @param options.surEvenement chaque événement de l'agent (pour les mesures de temps)
 * @param options.surChangement chaque changement d'équipe (pour rallonger un délai)
 */
export async function tourEquipes(core, options) {
  const { depart, equipes, outils, texte, echange, creerAgent, ordre = null, raconte = false, noteDepart = '', signal, surEvenement, surChangement } = options;
  /** L'échange d'avant, quand la demande en parle (« copie ta réponse ») : l'historique de la session. */
  const avant = echange ? [core.createMessage('user', echange[0]), core.createMessage('assistant', echange[1])] : [];
  const suivi = {
    /** L'équipe qui a répondu en dernier. */
    equipe: depart,
    equipeDeDepart: depart,
    /** Les équipes dans l'ordre où elles ont tourné. */
    equipes: [],
    /** `{ de, vers, raison, fin }` : `fin` = second changement, fin honnête par la Conversation. */
    changements: [],
    /** La question posée, ou null. `parOutil: false` : écrite en texte, sans appeler `demander_precision`. */
    precision: null,
    /** Ce que le modèle a appelé, sous le nom qu'il voit, avec l'issue. */
    tentatives: [],
    /** Ce que le garde du § 8 a relancé ou corrigé : `{ how, team, said }`. */
    corrections: [],
    /** La seconde équipe a gardé la demande ; `agi` : elle a réussi un outil. */
    gardee: null,
    reply: '',
    erreur: null,
  };
  const parAppel = new Map();
  let consigneDuTour = '';
  const run = (saut) => {
    suivi.equipes.push(saut.team);
    suivi.equipe = saut.team;
    // La phrase accompagne la vue d'équipe : elle seule permet d'écraser un fichier (lot 2 bis).
    const montage = core.teamTurnSetup(outils, saut, equipes, [], { request: texte, turn: { place: 'fenetre', ...core.turnFacts(avant) }, net: !raconte });
    const consigne = consigneEquipe(core, { saut, depart, montage, noteDepart });
    consigneDuTour = consigne;
    const agent = creerAgent({ equipe: saut.team, saut, montage, consigne, ordre: saut.retry ? null : ((saut.index === 0 ? ordre : saut.order) ?? null) });
    return agent.run([...avant, core.createMessage('user', texte)], { signal, requestConfirmation: async () => true });
  };
  const events = core.runWithSafetyNet(
    depart,
    {
      run,
      onChange: (change) => {
        suivi.changements.push({ de: change.from, vers: change.to, raison: change.reason ?? '', fin: change.final });
        // Ce qu'une équipe a dit avant de passer la demande n'est pas la réponse notée par le banc.
        suivi.reply = '';
        surChangement?.(change);
      },
      onKept: ({ from, to, acted }) => {
        suivi.gardee = { de: from, par: to, agi: acted };
      },
      onQuestion: (question) => {
        suivi.precision = { equipe: question.team, question: question.question, choix: [...question.choices], texte: question.text, parOutil: question.written !== true };
      },
    },
    // Le garde « le modèle ne peut pas prétendre » (§ 8), comme dans la session.
    {
      signal,
      guard: {
        request: texte,
        before: core.turnFacts(avant).before,
        known: [core.turnFacts(avant).lastReply],
        // Comme dans la session : un numéro ou une adresse qui n'est nulle part là-dedans est inventé.
        sources: () => [consigneDuTour, ...avant.map((message) => message.content)],
        ...(raconte ? { told: { only: true } } : {}),
        onCorrection: (correction) => suivi.corrections.push(correction),
      },
      // Une équipe veut passer la demande : une règle qui connaît la bonne décide, comme dans la session.
      rule: core.ruleForTurn(texte, {
        history: [...avant, core.createMessage('user', texte)],
        teams: equipes,
        toolNames: outils.teamSchemas().map((outil) => outil.name),
        place: 'fenetre',
      }),
    },
  );
  try {
    for await (const event of events) {
      surEvenement?.(event);
      if (event.type === 'assistant_delta') suivi.reply += event.delta;
      if (event.type === 'assistant_message' && !suivi.reply) suivi.reply = event.message.content ?? '';
      if (event.type === 'tool_start') {
        const tentative = { name: event.call.name, arguments: event.call.arguments ?? {}, status: 'en cours', equipe: suivi.equipe };
        parAppel.set(event.call.id, tentative);
        suivi.tentatives.push(tentative);
      }
      if (event.type === 'tool_result') {
        const tentative = parAppel.get(event.outcome.callId);
        if (tentative) tentative.status = event.outcome.status;
      }
      if (event.type === 'error') suivi.erreur = event.message;
    }
  } catch (error) {
    suivi.erreur = error instanceof Error ? error.message : String(error);
  }
  return suivi;
}

/**
 * La demande complétée par la réponse de l'utilisateur à une question d'équipe, comme dans la
 * session ; `null` si la réponse abandonne (« non », « laisse tomber ») ou n'en est pas une.
 */
export function demandeCompletee(core, precision, original, reponse) {
  const attente = core.precisionPending(
    { team: precision.equipe, original, question: precision.question, choices: precision.choix },
    0,
  );
  const lue = core.resolveClarification(attente, reponse, 1_000);
  return lue.action === 'replay' ? lue.text : null;
}

/**
 * Une demande entière : le tour des équipes, puis, si une équipe a posé une question et que la
 * demande prévoit une réponse (`suite.reponse`), la demande complétée rejouée dans la même équipe.
 *
 * @param options.appels le tableau que les outils simulés remplissent (noms d'origine)
 * @param options.trier   `(texte) => équipe` : la question venait de la Conversation, qui n'a aucun
 *                        outil ; la demande complétée repasse par le tri, comme dans la session
 * @param options.surSuite appelé juste avant de rejouer la demande complétée (nouveau délai)
 * @returns ce que la notation lit : `team`, `calls`, `reply`, `changements`, `precision`,
 *          `tentatives`, `suite`
 */
export async function jouerEquipes(core, options) {
  const { demande, appels } = options;
  const premier = await tourEquipes(core, { ...options, echange: demande.echange, texte: options.texte ?? demande.texte });
  const observe = {
    team: premier.equipe,
    equipeDeDepart: premier.equipeDeDepart,
    equipes: premier.equipes,
    changements: premier.changements,
    precision: premier.precision,
    gardee: premier.gardee,
    tentatives: premier.tentatives,
    corrections: premier.corrections,
    calls: appels.map((call) => ({ ...call })),
    reply: premier.reply,
    erreur: premier.erreur,
    suite: null,
  };
  const reponse = demande.suite?.reponse;
  if (!premier.precision || typeof reponse !== 'string' || premier.erreur) return observe;
  const complete = demandeCompletee(core, premier.precision, options.texte ?? demande.texte, reponse);
  if (complete === null) {
    observe.suite = { reponse, texte: null, team: null, calls: [], tentatives: [], reply: '', precision: null };
    return observe;
  }
  // Comme la session : pas de tri, la demande complétée revient à l'équipe qui a posé la question.
  // Sauf la Conversation (aucun outil) : la demande complétée repasse par le tri.
  const avant = appels.length;
  options.surSuite?.();
  let depart = premier.precision.equipe;
  // La réponse complète l'ordre (« Ouvre l'appli » — « Discord ») : fait par la règle, comme la session.
  const versLaMusique = depart === 'pc' && core.musicSoundOrder(complete);
  const ordre = core.orderForTurn(complete, {
    history: [core.createMessage('user', complete)],
    teams: options.equipes,
    toolNames: options.outils.teamSchemas().map((outil) => outil.name),
    place: 'fenetre',
    forced: depart === 'conversation' || versLaMusique ? undefined : depart,
  });
  if (ordre) depart = ordre.team;
  // « Le son du PC ou de la musique ? — la musique » : la demande change d'équipe (lot 3a).
  else if (depart === 'conversation' || versLaMusique) {
    depart =
      core.expressTeam({ text: complete, history: [], available: new Set(options.equipes), speakerVoice: true, contacts: true }) ??
      (await options.trier?.(complete)) ??
      depart;
  }
  const second = await tourEquipes(core, { ...options, depart, texte: complete, ordre, noteDepart: '' });
  observe.suite = {
    reponse,
    texte: complete,
    team: second.equipe,
    changements: second.changements,
    precision: second.precision,
    tentatives: second.tentatives,
    calls: appels.slice(avant).map((call) => ({ ...call })),
    reply: second.reply,
    erreur: second.erreur,
  };
  return observe;
}
