/**
 * Le temps de chacun, tiré de traces qui portent une heure. Pur : ni fichier, ni horloge. Un morceau : { de, a, genre }.
 *   travail  le modèle réfléchit ou écrit          attente  une commande, des essais ou un autre modèle tourne
 *   accord   il attend une réponse du patron       jeu, quota, panne  ce qui l'arrête
 * Un moment que rien ne mesure n'est pas compté.
 */
export const MIN = 60_000;
const SILENCE = 15 * MIN; // au-delà, un modèle « qui réfléchit » : le PC dormait, ou le programme s'est arrêté
const COMMANDE_LONGUE = MIN; // plus courte, elle fait partie du travail
export const MISSION_MUETTE = 25 * MIN;
const JOURNEE = 24 * 60 * MIN;
const RANG = ['travail', 'accord', 'jeu', 'quota', 'panne', 'attente']; // si deux choses à la fois : la première
const DEMANDES = new Set(['AskUserQuestion', 'ExitPlanMode']);
const LOCALE = /^\s*<(?:command-(?:name|message)|local-command-|bash-(?:input|stdout|stderr))/;
const REPONSE = new Set(['pense', 'outils', 'fini', 'coupe', 'quota', 'panne']); // seul le modèle, ou son arrêt, prouve qu'il travaillait

/** Sans recouvrement, dans l'ordre : deux sessions en même temps ne comptent qu'une fois. */
export function aplatir(morceaux) {
  const bords = morceaux.filter((m) => m.a > m.de).flatMap((m) => [[m.de, m.genre, 1], [m.a, m.genre, -1]]).sort((x, y) => x[0] - y[0]);
  const ouverts = Object.fromEntries(RANG.map((g) => [g, 0]));
  const suite = [];
  for (const [i, [t, genre, sens]] of bords.entries()) {
    ouverts[genre] += sens;
    const fin = bords[i + 1]?.[0];
    const la = RANG.find((g) => ouverts[g] > 0);
    if (!la || !(fin > t)) continue;
    const avant = suite.at(-1);
    if (avant?.genre === la && t - avant.a < 2000) avant.a = fin;
    else suite.push({ de: t, a: fin, genre: la });
  }
  return suite;
}

/** Ce qui tombe entre deux instants, en millisecondes par genre. */
export function sommes(morceaux, de, a) {
  const tout = Object.fromEntries(RANG.map((g) => [g, 0]));
  for (const m of morceaux) tout[m.genre] += Math.max(0, Math.min(m.a, a) - Math.max(m.de, de));
  return tout;
}

/** Pendant un jeu, une mission est en pause : ce n'est pas du travail. */
export function sansJeu(morceaux, jeux) {
  return morceaux.flatMap((m) => {
    if (m.genre !== 'travail' && m.genre !== 'attente') return [m];
    const suite = [];
    let de = m.de;
    for (const j of jeux) {
      if (j.a <= de || j.de >= m.a) continue;
      if (j.de > de) suite.push({ ...m, de, a: j.de });
      suite.push({ de: Math.max(de, j.de), a: Math.min(m.a, j.a), genre: 'jeu' });
      de = Math.min(m.a, j.a);
    }
    return de < m.a ? [...suite, { ...m, de }] : suite;
  });
}

/* ——— Une conversation Claude Code : l'heure et la sorte de chaque ligne, jamais son texte ——— */

/** D'une ligne, seulement ce qui sert. `null` : elle ne dit rien de l'activité. */
export function reperer(ligne) {
  const t = Date.parse(ligne?.timestamp);
  if (!Number.isFinite(t) || ligne.isSidechain) return null;
  const blocs = Array.isArray(ligne.message?.content) ? ligne.message.content : [];
  if (ligne.type === 'assistant') {
    if (ligne.isApiErrorMessage) return { t, quoi: ligne.error === 'rate_limit' ? 'quota' : 'panne' };
    const outils = blocs.filter((b) => b?.type === 'tool_use');
    if (outils.length) return { t, quoi: 'outils', ids: outils.map((b) => b.id), demande: outils.some((b) => DEMANDES.has(b.name)) };
    return { t, quoi: /^(?:end_turn|stop_sequence|refusal|max_tokens)$/.test(ligne.message?.stop_reason ?? '') ? 'fini' : 'pense' };
  }
  if (ligne.type === 'user') {
    const rendus = blocs.filter((b) => b?.type === 'tool_result');
    if (rendus.length) return { t, quoi: 'rendus', ids: rendus.map((b) => b.tool_use_id) };
    // on ne regarde que les marques que Claude Code pose lui-même en tête de ligne
    const debut = String((blocs.length ? blocs[0]?.text : ligne.message?.content) ?? '');
    if (debut.startsWith('[Request interrupted')) return { t, quoi: 'coupe' };
    // écrite par le logiciel (commande locale, rappel, résumé) : rien ne dit que le modèle va répondre
    return { t, quoi: ligne.isMeta || ligne.isCompactSummary || LOCALE.test(debut) ? 'note' : 'demande' };
  }
  if (ligne.type === 'system' && /^(?:turn_duration|stop_hook_summary)$/.test(ligne.subtype ?? '')) return { t, quoi: 'fini' };
  return null;
}

export const debutDeSession = () => ({ etat: 'fini', t: 0, depuis: 0, outils: [], demande: false, morceaux: [] });

/** Avance d'une ligne. `s` se garde d'une lecture à l'autre. */
export function avancer(s, r) {
  if (!r) return;
  const t = Math.max(r.t, s.t);
  // Une ligne du logiciel ne change rien. Elle n'est retenue que si le modèle y répond (commande maison, relance).
  if (r.quoi === 'note') {
    if (s.etat === 'fini') s.note = t;
    return;
  }
  const depuisNote = s.note && REPONSE.has(r.quoi) && t - s.note <= SILENCE ? s.note : null;
  delete s.note;
  if (s.etat === 'fini' && depuisNote) ajouter(s, depuisNote, t, 'travail');
  if (s.etat === 'pense' && REPONSE.has(r.quoi) && t - s.t <= SILENCE) ajouter(s, s.t, t, 'travail');
  if (s.etat === 'quota' || s.etat === 'panne') ajouter(s, s.t, t, s.etat);
  if (s.etat === 'outils') {
    if (r.quoi === 'rendus') s.outils = s.outils.filter((id) => !r.ids.includes(id));
    const encore = r.quoi === 'outils' || (r.quoi === 'rendus' && s.outils.length > 0) || r.quoi === 'pense';
    if (encore) {
      if (r.quoi === 'outils') {
        s.outils.push(...r.ids);
        s.demande ||= r.demande;
      }
      s.t = t;
      return;
    }
    const long = t - s.depuis >= COMMANDE_LONGUE;
    ajouter(s, s.depuis, t, s.demande ? 'accord' : long ? 'attente' : 'travail');
    s.outils = [];
  }
  const suite = { outils: 'outils', rendus: 'pense', demande: 'pense', pense: 'pense', fini: 'fini', coupe: 'fini', quota: 'quota', panne: 'panne' }[r.quoi];
  // une nouvelle demande efface celle qui n'a pas eu de réponse
  if (suite !== s.etat || suite === 'outils' || r.quoi === 'demande') s.depuis = depuisNote && suite === 'pense' ? depuisNote : t;
  s.etat = suite;
  if (suite === 'outils') {
    s.outils = [...r.ids];
    s.demande = r.demande;
  }
  s.t = t;
}

function ajouter(s, de, a, genre) {
  if (!(a > de) || !de) return;
  const avant = s.morceaux.at(-1);
  if (avant?.genre === genre && de - avant.a < 2000) avant.a = a;
  else s.morceaux.push({ de, a, genre });
}

/** Ce qu'une session faisait à sa dernière ligne, et depuis quand. */
export function sessionMaintenant(s, maintenant) {
  if (!s.t) return null;
  const debut = s.morceaux.at(-1)?.genre === 'travail' && s.depuis - s.morceaux.at(-1).a < 2000 ? s.morceaux.at(-1).de : s.depuis;
  if (s.etat === 'outils') {
    if (s.demande) return { genre: 'accord', depuis: s.depuis };
    if (maintenant - s.depuis < COMMANDE_LONGUE) return { genre: 'travail', depuis: debut };
    // Une commande de plusieurs heures, ou une fenêtre fermée au milieu : rien ne permet de le dire.
    return maintenant - s.depuis < 3 * 60 * MIN ? { genre: 'attente', depuis: s.depuis, quoi: 'une commande' } : { genre: 'inconnu', depuis: s.t };
  }
  if (s.etat === 'pense') return maintenant - s.t <= SILENCE ? { genre: 'travail', depuis: debut } : { genre: 'inconnu', depuis: s.t };
  if (s.etat === 'quota' || s.etat === 'panne') return { genre: s.etat, depuis: s.depuis };
  return { genre: 'repos', depuis: s.t };
}

/** Le morceau en cours, pas encore écrit dans `morceaux`. */
export function enCours(s, maintenant) {
  const m = sessionMaintenant(s, maintenant);
  if (!m || m.genre === 'inconnu' || m.genre === 'repos') return [];
  return [{ de: s.etat === 'pense' ? s.t : s.depuis, a: maintenant, genre: m.genre }];
}

/* ——— Les missions de l'apprenti ——— */

const phrase = (t, max = 160) => {
  const un = String(t ?? '').replace(/\s+/g, ' ').trim();
  const fin = /^.{12,}?[.!?](?=\s|$)/.exec(un)?.[0] ?? un;
  return fin.length > max ? `${fin.slice(0, max).replace(/\s+\S*$/, '')}…` : fin;
};
const ACTIVES = new Set(['running', 'task', 'waiting-answers']);

/**
 * Le modèle suivi, sous tous ses noms (« qwen4:35b », « hf.co/unsloth/Qwen4-35B… », « qwen-4 »), et pas ses voisins
 * (« qwen4.5 »). La même règle que Jarvis : `isQwen4`, `packages/core/src/providers/modelManual.ts`.
 */
function modeleSuivi(modele) {
  if (!modele) return () => true;
  const nom = modele.replace(/-/g, '').replace(/[^a-z0-9]/gi, '\\$&').replace(/([a-z])(?=\d)/gi, '$1-?');
  const regle = new RegExp(`(?:^|/)${nom}(?![\\d.])`, 'i');
  return (autre) => regle.test(autre.trim());
}

/**
 * Une mission faite par la fenêtre de Jarvis. `reponses` : l'heure de chaque réponse du modèle (`reflexion.txt`) ;
 * `ecrit` : la dernière écriture de ses fichiers ; `modele` : le modèle suivi.
 */
export function lireMission(m, { reponses = [], ecrit, modele, maintenant, derniere = true }) {
  const active = ACTIVES.has(m.status);
  const attend = m.status === 'waiting-answers' || m.steps.some((e) => e.status === 'waiting');
  // Fermé d'un coup, Jarvis laisse une mission « en cours » : sans trace récente, elle ne l'est plus.
  const vivante = active && derniere && (attend ? maintenant - ecrit < JOURNEE : maintenant - ecrit < MISSION_MUETTE);
  const morceaux = [];
  const suivi = modeleSuivi(modele);
  let maintenantLa = null;
  for (const e of m.steps) {
    if (!Number.isFinite(e.startedAt)) continue;
    const ouverte = !Number.isFinite(e.finishedAt);
    const fin = ouverte ? (vivante ? maintenant : ecrit) : e.finishedAt;
    const humain = e.actor === 'USER' || e.status === 'waiting';
    const lui = Boolean(e.model) && suivi(e.model);
    const genre = humain ? 'accord' : lui ? 'travail' : 'attente';
    const dernier = lui ? reponses.filter((t) => t >= e.startedAt && t <= fin + 1000).at(-1) : null;
    if (e.status === 'skipped') {
      // Coupée : l'heure de fin écrite est celle du ménage, pas celle de l'arrêt.
      if (dernier) morceaux.push({ de: e.startedAt, a: dernier, genre });
    } else if (genre === 'accord' && lui && dernier) {
      morceaux.push({ de: e.startedAt, a: dernier, genre: 'travail' }, { de: dernier, a: fin, genre });
    } else if (lui && !ouverte && dernier && fin - dernier >= MIN) {
      // Après sa dernière réponse, ce n'est plus lui : une question posée au patron, sinon une commande.
      morceaux.push({ de: e.startedAt, a: dernier, genre }, { de: dernier, a: fin, genre: e.id === 'goal' && m.answers?.length ? 'accord' : 'attente' });
    } else morceaux.push({ de: e.startedAt, a: fin, genre });
    if (vivante && ouverte && !['done', 'failed', 'skipped'].includes(e.status))
      maintenantLa = { genre, depuis: genre === 'accord' && dernier ? dernier : e.startedAt, quoi: e.label, ...(e.model && !lui ? { autre: e.model } : {}) };
  }
  if (active && !vivante) maintenantLa = { genre: 'inconnu', depuis: ecrit };
  else if (vivante && !maintenantLa) maintenantLa = { genre: 'attente', depuis: ecrit, quoi: 'l’étape suivante' };
  const resultat = m.verdict === 'success' ? 'reussie' : m.verdict === 'failed' ? 'ratee' : m.verdict === 'stopped' || m.status === 'cancelled' ? 'arretee' : active ? (vivante ? 'en-cours' : 'coupee') : m.status === 'failed' ? 'ratee' : 'a-verifier';
  return {
    morceaux,
    maintenant: maintenantLa && { ...maintenantLa, mission: phrase(m.request, 110) },
    mission: { de: m.createdAt, a: vivante ? null : (active ? ecrit : m.updatedAt), quoi: phrase(m.request, 110), resultat, raison: ['ratee', 'arretee', 'a-verifier'].includes(resultat) ? phrase(m.summary) || null : null },
  };
}

/** Une mission faite par la commande : chaque réponse, son début et sa durée. Entre deux, les essais tournent. */
export function lireReponses(lignes, modele) {
  const suite = [];
  const suivi = modeleSuivi(modele);
  for (const { t, ms, modele: nom } of [...lignes].sort((a, b) => a.t - b.t)) {
    const avant = suite.at(-1);
    if (avant && t > avant.a && t - avant.a < 60 * MIN) suite.push({ de: avant.a, a: t, genre: 'attente' });
    suite.push({ de: t, a: t + ms, genre: suivi(nom) ? 'travail' : 'attente' });
  }
  return suite;
}

/* ——— Les jours ——— */

/** Minuit, à l'heure de l'équipe. */
export function debutDuJour(t, fuseau) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: fuseau, hour: 'numeric', minute: 'numeric', second: 'numeric', hourCycle: 'h23' }).formatToParts(t).map((x) => [x.type, Number(x.value)]));
  const minuit = Math.floor(t / 1000) * 1000 - (p.hour * 3600 + p.minute * 60 + p.second) * 1000;
  // Le jour du changement d'heure, on retombe une heure à côté.
  const reste = Number(new Intl.DateTimeFormat('en-GB', { timeZone: fuseau, hour: 'numeric', hourCycle: 'h23' }).format(minuit));
  return minuit + (reste === 23 ? 3600_000 : reste === 1 ? -3600_000 : 0);
}

/** Les sept derniers jours, d'aujourd'hui au plus ancien. */
export function septJours(maintenant, fuseau) {
  const jours = [{ de: debutDuJour(maintenant, fuseau), a: maintenant }];
  while (jours.length < 7) {
    const a = jours.at(-1).de;
    jours.push({ de: debutDuJour(a - 12 * 3600_000, fuseau), a });
  }
  return jours;
}
