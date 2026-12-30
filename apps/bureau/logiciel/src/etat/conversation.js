/**
 * Une discussion avec un agent, quelle que soit l'IA derrière. Chaque IA traduit ce qu'elle dit en quelques nouvelles
 * simples (`suivre`), dans `electron/ias/`. Pur : ni programme, ni fichier, ni horloge. Chaque élément du fil porte `v`, la
 * version de son dernier changement : la fenêtre ne redemande que ce qui a bougé.
 */
const GARDER = 300; // éléments du fil
const LONG = 6000; // d'un détail technique
const FICHE = /```fiche[ \t]*\r?\n([\s\S]*?)\r?\n```/;

export const nouvelle = () => ({ v: 1, suite: 1, fil: [], maintenant: { genre: 'arrete', depuis: 0 }, limites: null, taches: [], nonLu: false });

export const court = (t, max) => {
  const un = String(t ?? '');
  return un.length > max ? `${un.slice(0, max)}\n… (coupé, ${un.length} caractères)` : un;
};
/** Un élément de plus dans le fil. */
export function ajouter(c, element) {
  const e = { id: `e${c.suite++}`, ...element, v: ++c.v };
  c.fil.push(e);
  if (c.fil.length > GARDER) c.fil.splice(0, c.fil.length - GARDER);
  return e;
}
export const toucher = (c, e) => (e.v = ++c.v);

export function passer(c, genre, t, quoi = null) {
  const m = c.maintenant;
  if (m.genre === genre && m.quoi === quoi) return;
  c.maintenant = { genre, depuis: m.genre === genre ? m.depuis : t, quoi };
  c.v++;
}

const dernierLui = (c) => c.fil.findLast((e) => e.genre === 'lui' && e.encours);
const demandesOuvertes = (c) => c.fil.filter((e) => (e.genre === 'accord' || e.genre === 'question') && !e.reponse);
export const demandeOuverte = (c) => demandesOuvertes(c)[0] ?? null;

function parler(c, texte, t, fini) {
  let e = dernierLui(c);
  if (!e) {
    if (!texte) return;
    e = ajouter(c, { genre: 'lui', texte: '', t, encours: true });
  }
  e.texte = texte;
  toucher(c, e);
  if (!fini) return;
  delete e.encours;
  const fiche = lireFiche(texte);
  if (fiche) e.fiche = fiche;
  c.nonLu = true;
}

function agir(c, { id, phrase, detail }, t) {
  let groupe = c.fil.at(-1);
  if (groupe?.genre !== 'actions') groupe = ajouter(c, { genre: 'actions', t, liste: [] });
  groupe.liste.push({ id, phrase, detail: court(detail, LONG), etat: 'encours' });
  toucher(c, groupe);
  passer(c, 'travaille', t, phrase);
}

/** Rien ne tourne plus : ce qui était ouvert ne le reste pas. */
export function arreter(c, t, raison = null, genre = 'arrete') {
  for (const e of c.fil) {
    let change = false;
    if (e.encours) { delete e.encours; change = true; }
    if ((e.genre === 'accord' || e.genre === 'question') && !e.reponse) { e.reponse = 'annulee'; delete e.part; change = true; }
    if (e.genre === 'patron' && e.etat === 'envoye') { e.etat = 'perdu'; change = true; }
    if (e.genre === 'actions') for (const a of e.liste) if (a.etat === 'encours') { a.etat = 'coupe'; change = true; }
    if (change) toucher(c, e);
  }
  c.taches = [];
  passer(c, genre, t, raison);
}

const NOUVELLES = {
  /** Mon message est arrivé. Sans `uuid` : celui qui répondait à une demande. */
  lu(c, x, t) {
    for (const e of c.fil) if (e.genre === 'patron' && e.etat === 'envoye' && (x.uuid ? e.uuid === x.uuid : e.enReponse)) {
      e.etat = 'lu';
      toucher(c, e);
    }
    if (x.uuid) passer(c, 'travaille', t, 'réfléchit');
  },
  pense: (c, x, t) => passer(c, 'travaille', t, x.texte),
  lettres: (c, x, t) => parler(c, (dernierLui(c)?.texte ?? '') + x.texte, t, false),
  dit: (c, x, t) => x.texte?.trim() && parler(c, x.texte, t, true),
  agit: agir,
  rendu(c, x, t) {
    for (const g of c.fil) {
      const a = g.genre === 'actions' && g.liste.find((y) => y.id === x.id);
      if (!a) continue;
      a.etat = x.bon ? 'fait' : 'rate';
      if (x.texte?.trim()) a.rendu = court(x.texte, LONG);
      toucher(c, g);
    }
    if (c.maintenant.genre === 'travaille') passer(c, 'travaille', t, 'réfléchit');
  },
  retire(c, x) {
    const e = c.fil.find((y) => y.demande === x.id && !y.reponse);
    if (!e) return;
    e.reponse = 'annulee';
    toucher(c, e);
  },
  limites(c, x, t) {
    c.limites = { cinqHeures: x.cinqHeures, semaine: x.semaine, t };
    if (x.quota === undefined) delete c.quota;
    else c.quota = x.quota || t;
    c.v++;
  },
  fond(c, x) {
    c.taches = x.debut ? [...c.taches, x.id] : c.taches.filter((y) => y !== x.id);
  },
  note: (c, x, t) => ajouter(c, { genre: 'note', t, texte: x.texte, ...(x.alerte ? { alerte: true } : {}) }),
  /** Son tour est fini. `panne` : une phrase qui dit pourquoi il n'a pas pu. */
  fini(c, x, t) {
    for (const e of c.fil) if (e.encours) { delete e.encours; toucher(c, e); }
    if (c.quota) return passer(c, 'quota', t);
    if (!x.panne) return passer(c, 'repos', t);
    ajouter(c, { genre: 'note', t, texte: x.panne, alerte: true });
    arreter(c, t, null, 'panne');
  },
};

/** Avance d'une nouvelle. Ces mots-là, avec `demande` ci-dessous, sont tout ce qu'une IA peut dire au bureau. */
export function suivre(c, x, t) {
  if (Object.hasOwn(NOUVELLES, x.quoi)) NOUVELLES[x.quoi](c, x, t);
}

/** L'IA demande quelque chose au patron : une question avec des choix, ou un accord sur une action exacte. */
export function demander(c, { id, questions, phrase, exact, raison = null }, t) {
  c.nonLu = true;
  const e = ajouter(c, questions ? { genre: 'question', t, demande: id, questions } : { genre: 'accord', t, demande: id, phrase, exact, raison });
  passer(c, 'attend', t);
  return e;
}

/** Sa réponse part. Tant que l'IA ne l'a pas reçue, rien n'est dit accepté ni refusé. */
export function envoyer(c, e) {
  e.part = true;
  delete e.echec;
  toucher(c, e);
}
/** Elle n'est pas arrivée, c'est sûr : la demande attend toujours, et dit pourquoi. */
export function pasArrivee(c, e, echec) {
  delete e.part;
  if (!e.reponse) e.echec = echec;
  toucher(c, e);
}
/** L'IA a reçu sa réponse (ou on ne sait pas : `incertaine`). Son tour a pu finir entre-temps : on ne le rouvre pas. */
export function repondre(c, e, reponse, t, texte = null) {
  delete e.part;
  delete e.echec;
  e.reponse = reponse;
  if (texte) e.texte = texte;
  toucher(c, e);
  if (!demandesOuvertes(c).length && c.maintenant.genre === 'attend') passer(c, 'travaille', t, 'réfléchit');
}

/* ——— La fiche d'un nouveau ——— */

const HEURE = (h) => h >= 0 && h < 24;
const MINUTE = (m) => m >= 0 && m < 60;
/** « aucun », « chaque heure à la minute 12 », « chaque jour à 9 h 05 ». `undefined` : pas compris. */
export function lireReveil(texte) {
  const t = String(texte ?? '').toLowerCase().trim().replace(/\.$/, '');
  if (!t || /^(?:aucun|non|jamais|pas de réveil|à la demande)\b/.test(t)) return null;
  const h = /^(?:chaque|toutes les) heures?\D*?(?:minute\s*)?(\d{1,2})$/.exec(t);
  if (h && MINUTE(+h[1])) return { minute: +h[1] };
  const j = /^(?:chaque jour|tous les jours)\D*?(\d{1,2})\s*(?:h|:)\s*(\d{2})?$/.exec(t);
  if (j && HEURE(+j[1]) && MINUTE(+(j[2] ?? 0))) return { minute: +(j[2] ?? 0), heures: [+j[1]] };
  return undefined;
}
export const direReveil = (r) => (!r ? 'ne se réveille pas seul' : r.heures?.length ? `se réveille à ${r.heures.map((h) => `${h} h ${String(r.minute).padStart(2, '0')}`).join(', ')}` : `se réveille toutes les heures, à la minute ${r.minute}`);

const enMots = (t) => new Set(t.split(' '));
const DISCUTER = enMots('discuter discussion parler repondre conseiller');
const LIRE = enMots('lire lecture fichier fichiers projet');
const AUTOUR = enMots('a au aux avec besoin c ce d de des du en est et faut il j juste l la le les ou qu que rien seulement simplement suffisent suffit te toi tu un une uniquement vraiment y');
/**
 * Ce que le poste demande : discuter, lire les fichiers, ou écrire du code. Toute la ligne compte, pas son premier mot : un
 * petit besoin n'est cru que si chaque mot est connu. Un mot de plus, ou rien d'écrit : tout, par prudence.
 */
export function lireBesoins(texte, reveil = null) {
  const mots = String(texte ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().match(/[\p{L}\d]+/gu) ?? [];
  const dits = mots.filter((m) => !AUTOUR.has(m));
  const base = !dits.length || dits.some((m) => !DISCUTER.has(m) && !LIRE.has(m)) ? ['lire', 'coder'] : dits.some((m) => LIRE.has(m)) ? ['lire'] : [];
  return reveil ? [...base, 'seul'] : base;
}

/** Le bloc que l'agent écrit quand sa fiche est prête : trois lignes d'en-tête, puis le texte. */
export function lireFiche(message) {
  const bloc = FICHE.exec(message)?.[1];
  if (!bloc) return null;
  const poste = /^poste\s*:\s*(.+)$/im.exec(bloc)?.[1].trim().replace(/[.*_`]+$/, '') ?? '';
  const reveil = lireReveil(/^r[ée]veil\s*:\s*(.*)$/im.exec(bloc)?.[1]);
  const besoins = lireBesoins([...bloc.matchAll(/^besoins?[ \t]*:(.*)$/gim)].map((x) => x[1]).join(' '), reveil);
  const texte = bloc.replace(/^(?:poste|r[ée]veil|besoins?)\s*:.*\r?\n?/gim, '').trim();
  const manque = !poste || poste.length > 40 ? 'Il manque le nom du poste (40 lettres au plus).' : texte.length < 80 ? 'Le texte est trop court.' : reveil === undefined ? 'Je ne comprends pas son heure de réveil.' : null;
  return { poste, reveil: reveil ?? null, besoins, texte, manque };
}
export const sansFiche = (texte) => texte.replace(FICHE, '').replace(/\n{3,}/g, '\n\n').trim();
/** Ce qu'il écrit avant et après sa fiche. */
export const autourDeFiche = (texte) => texte.split(FICHE).filter((_, i) => i !== 1).map((x) => x.trim());

export const etiquetteFichier = (poste) => poste.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-|-$/g, '') || 'AGENT';

/** Pour une conversation neuve : ce qu'ils se sont dit en dernier, mot pour mot, sans les détails techniques. */
export function resumer(c, combien = 12, max = 6000) {
  const lignes = c.fil.filter((e) => (e.genre === 'patron' && e.etat !== 'perdu') || (e.genre === 'lui' && !e.encours))
    .slice(-combien).map((e) => `${e.genre === 'patron' ? 'Le patron' : 'Toi'} : ${court(sansFiche(e.texte), 900)}`);
  while (lignes.join('\n\n').length > max) lignes.shift();
  return lignes.join('\n\n');
}

/** Le prochain réveil après `t`. L'heure est celle du PC. */
export function prochainReveil(r, t) {
  if (!r) return null;
  const d = new Date(t);
  d.setSeconds(0, 0);
  for (let i = 0; i < 49; i++) {
    const e = new Date(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours() + i, r.minute);
    if (e.getTime() > t && (!r.heures?.length || r.heures.includes(e.getHours()))) return e.getTime();
  }
  return null;
}
