/**
 * L'état réel de l'équipe, tiré de ses cartes, de son rapport et de ses envois. Pur : ni réseau, ni horloge, ni
 * modèle. Rien n'est deviné : ce qui n'est pas écrit est « inconnu ».
 */

export const sansAccent = (t) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

/** « 29/12, 11 h 35 » à l'heure de l'équipe → millisecondes. Sans année : la plus récente qui ne soit pas dans l'avenir. */
export function instant(jour, mois, h, m, fuseau, maintenant) {
  const horloge = new Intl.DateTimeFormat('en-GB', {
    timeZone: fuseau, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', hourCycle: 'h23',
  });
  const la = (t) => {
    const p = Object.fromEntries(horloge.formatToParts(t).map((x) => [x.type, Number(x.value)]));
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
  };
  const en = (annee) => {
    const voulu = Date.UTC(annee, mois - 1, jour, h, m);
    const essai = voulu - (la(voulu) - voulu);
    return voulu - (la(essai) - essai);
  };
  const annee = new Date(maintenant).getUTCFullYear() + 1;
  return [annee, annee - 1, annee - 2].map(en).find((t) => t <= maintenant + 864e5);
}

/** Le texte sans Markdown, tel quel. */
const propre = (texte) =>
  texte
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\*\*|`/g, '')
    .replace(/\s+([.,])/g, '$1').replace(/([.,:])[.,]+(?=\s|$)/g, '$1')
    .replace(/\s+/g, ' ')
    .replace(/^[\s,.:;—–-]+/, '')
    .trim()
    // une espace qui ne se coupe pas avec les guillemets et la ponctuation double
    .replace(/« /g, '«\u00a0')
    .replace(/ (?=[»:;!?])/g, '\u00a0');

/** Le texte sans Markdown, coupé à une fin de phrase ou de mot. */
export function court(texte, max = 170) {
  const net = propre(texte.replace(/\*\*|`/g, '')
    // les numéros d'envoi ne disent rien à celui qui regarde
    .replace(/\s*\((?:[^()]*\s)?(?=[0-9a-f]*\d)[0-9a-f]{7,10}\)/g, '')
    .replace(/(?:,\s*(?:(?:commit|sur|de|avec)\s+)?|\s*\b(?:commit|sur|de|avec)\s+)(?=[0-9a-f]*\d)(?=[0-9a-f]*[a-f])[0-9a-f]{7,10}\b/g, ''));
  if (net.length <= max) return net;
  const phrases = net.slice(0, max).match(/^.*[.!?»](?=\s)/)?.[0];
  if (phrases && phrases.length > max * 0.4) return phrases;
  return `${net.slice(0, max).replace(/\s+\S*$/, '').replace(/[\s,;:(«–—-]+$/, '')}…`;
}

const majuscule = (t) => t.charAt(0).toUpperCase() + t.slice(1);

const LIGNE = /^- \**(\d{1,2})\/(\d{1,2})(?!\d)(?:,?\s+(\d{1,2})\s?h(?:\s?(\d{2}))?(?!\p{L}))?\s*(?:\(([^)]{2,60})\)|,\s*(\p{L}+)(?=\s*[.:]))?(.*)$/u;

/** Ce qu'une ligne de journal annonce. Seul le début compte : la suite raconte. */
export function genre(texte) {
  const tout = sansAccent(court(texte, 260));
  const t = tout.replace(/^controles sans windows[^:]*:\s*/, '');
  if (/^(je (re)?prends|(re)?pris(e|es)?\b(?! en compte)|(re)?prend\b|(la )?correction commencee|commence)/.test(t)) return 'prise';
  if (/^(a corriger|pas bon|ratee?\b|renvoyee?)/.test(t)) return 'renvoyee';
  if (/^validee?s?\b/.test(t)) return 'validee';
  // sa part est bonne ; la carte n'est validée que si les deux le sont
  if (/^(bon(ne)?s?\b|part windows bonne)/.test(t)) return 'bonne';
  if (/^(a verifier|rendue?|corrigee?\b|finie?\b)/.test(t)) return 'rendue';
  if (/^attend\b|l'aspect te plait/.test(t)) return 'question';
  // « essai en vrai : à corriger », « relecture de …, à corriger » : le verdict vient après ce qui a été essayé (comme Jarvis)
  if (/^(?!je\s|j['’]|validee|verifiee|bon|part\s)[^\n]{0,140}?(?:[:,]\s*(?:toujours )?|pas validee,\s*|\b(?:un|deux|trois)(?: seul)? points? )a corriger(?=\s*(?:$|[.,;:(]))/.test(t)) return 'renvoyee';
  // « par la fenêtre sur `abc` : part Windows bonne. »
  const suite = /^par la fenetre[^:]{0,60}:\s*(.*)$/.exec(t)?.[1];
  return suite ? genre(suite) : 'note';
}

/** L'annonce est déjà dite par l'étiquette (« renvoyée », « validée »…) : on garde la suite, s'il y en a une. */
function sansAnnonce(t, max) {
  const suite = t
    .replace(/^contrôles sans windows[^:]*:\s*/i, '')
    .replace(/^(à corriger|à vérifier|validée?s?|bon(?:ne)?|pris(?:e)?|corrigée?|attend \p{L}+)\s*[.,:]\s*/iu, '');
  return court(suite.length > 8 ? suite : t, max);
}

/** Pourquoi une carte est renvoyée : ce qui a raté, écrit dessous (« Obtenu », « Sorti », « Faux »), ou la suite de la ligne. */
function raison(reste, suite) {
  for (const x of suite) {
    const p = /^\s+- \**((?:ce qui sort|obtenu|faux|raté|inventé|oublié)[^:*]{0,40})\**\s*:\s*(.*)$/i.exec(x);
    if (p) return court(p[2] || p[1]);
  }
  const cellules = (x) => x.split('|').slice(1, -1).map((c) => c.trim());
  const tete = suite.findIndex((x) => /^\s*\|.*\|\s*(?:obtenu|sorti)/i.test(x));
  if (tete >= 0) {
    const colonne = cellules(suite[tete]).findIndex((c) => /^(?:obtenu|sorti)/i.test(c));
    const bonne = (rang) => rang.some((c) => /^\**bon(?:ne)?s?\b/i.test(c)); // ce qui a marché n'est pas la raison
    for (const x of suite.slice(tete + 2)) {
      const rang = cellules(x);
      if (!rang.length) break;
      if (rang[colonne] && !bonne(rang)) return court(rang[colonne]);
    }
  }
  const phrases = sansAnnonce(court(reste, 1200), 1200).split(/(?<=[.!?])\s+(?=[\p{Lu}\d«])/u);
  const dit = phrases.filter((x) => !/^(\(|essayé|bien mieux|banc|(?:\p{L}+ième )?examen[^:]*$|relecture|version \S+, |à corriger\.?$)/iu.test(x)).join(' ');
  return dit ? court(dit) : 'La raison est détaillée sur la carte.';
}

/** Une carte. `null` : ce fichier n'en est pas une. */
export function lireCarte(fichier, texte, { fuseau, maintenant }) {
  const nom = /^(\d{1,3}[a-z]?)-([\w-]+)\.md$/.exec(fichier);
  const net = texte.replace(/\r\n/g, '\n').replace(/^\uFEFF/, '');
  const tete = /^---\n([\s\S]*?)\n---/.exec(net)?.[1];
  if (!nom || tete === undefined) return null;
  const champ = (cle) => new RegExp(`^${cle}:[ \\t]*(.*)$`, 'm').exec(tete)?.[1]?.trim() ?? '';
  const missions = /^(\d{1,3})\s*\/\s*(\d{1,3})$/.exec(champ('missions'));
  const journal = [];
  const lignes = net.split('\n');
  for (const [i, ligne] of lignes.entries()) {
    const l = LIGNE.exec(ligne);
    if (!l) continue;
    const [, jour, mois, h, m, entre, seul, reste] = l;
    if (jour > 31 || mois > 12 || h > 23 || m > 59) continue;
    const quoi = genre(reste);
    const dite = majuscule(sansAnnonce(court(reste, 260)));
    const suite = lignes.slice(i + 1);
    const fin = suite.findIndex((x) => /^(- |#)/.test(x));
    const pourquoi = majuscule(raison(reste, suite.slice(0, fin < 0 ? 40 : fin)));
    journal.push({
      t: instant(+jour, +mois, +(h ?? 0), +(m ?? 0), fuseau, maintenant),
      precis: h !== undefined,
      qui: (entre ?? seul ?? '').split(',')[0].trim(),
      genre: quoi,
      texte: quoi === 'renvoyee' ? pourquoi : dite,
      pourquoi, // au cas où la carte dirait que cette ligne est un renvoi
    });
  }
  return {
    id: nom[1],
    fichier,
    titre: (/^# (.+)$/m.exec(net)?.[1] ?? nom[2]).replace(/^\d{1,3}[a-z]?\s*[—–-]\s*/, '').trim(),
    statut: champ('statut'),
    pour: champ('pour'),
    auteur: champ('auteur'),
    quand: champ('quand'), // « plus-tard », « annulee » : personne ne la prend, elle n'attend personne
    apres: champ('depend-de').match(/\b\d{1,3}[a-z]?\b/g) ?? [],
    missions: missions ? { faites: +missions[1], prevues: +missions[2] } : null,
    journal,
  };
}

export const cite = (titre, id) => new RegExp(`(^|[^0-9a-z])${id}(?![0-9a-z])`).test(titre);
export const cleDeLigne = (l) => `${l.t}|${l.qui}`;
const PAR_STATUT = { 'en-cours': 'prise', 'a-verifier': 'rendue', 'a-corriger': 'renvoyee', validee: 'validee' };
const genreDuStatut = (s) => PAR_STATUT[s] ?? (s?.startsWith('attend') ? 'question' : null);

/**
 * Le journal d'une carte, où un changement de statut vaut plus que les mots. `passe` : la même carte à des moments
 * successifs, du plus ancien à maintenant (`statut`, `lignes` : les clés de son journal, `commits` : ce qui est arrivé
 * depuis le moment d'avant). La ligne écrite avec le changement l'annonce, quelle que soit sa formulation ; aucune ligne :
 * le changement se montre quand même, sans signature.
 */
export function journalVrai(carte, passe, connu = () => true) {
  const journal = carte.journal.map((l) => ({ ...l }));
  for (let i = 1; i < (passe?.length ?? 0); i++) {
    const [avant, apres] = [passe[i - 1], passe[i]];
    const quoi = genreDuStatut(apres.statut);
    const neuves = journal
      .filter((l) => l.precis && apres.lignes.includes(cleDeLigne(l)) && !avant.lignes.includes(cleDeLigne(l)))
      .sort((a, b) => b.t - a.t);
    if (!quoi || !avant.statut || avant.statut === apres.statut) {
      // rien n'a changé : celui qui n'a pas de poste ici raconte, il n'annonce pas
      for (const l of avant.statut ? neuves : []) if (!connu(l.qui)) l.genre = 'note';
      continue;
    }
    if (neuves.some((l) => l.genre === quoi)) continue;
    const libres = neuves.filter((l) => l.genre === 'note' || l.genre === 'bonne');
    const ligne = libres.find((l) => connu(l.qui)) ?? libres[0];
    if (ligne) Object.assign(ligne, { genre: quoi, texte: quoi === 'renvoyee' ? ligne.pourquoi : ligne.texte });
    else {
      const envoi = apres.commits.find((c) => cite(c.titre, carte.id)) ?? apres.commits[0];
      if (envoi) journal.push({ t: envoi.t, precis: true, qui: 'quelqu’un', genre: quoi, texte: 'Le statut de la carte a changé, sans un mot dans son journal.' });
    }
  }
  return journal;
}

/**
 * Ce qui est demandé au patron. Un agent attend une réponse, ou il n'attend rien : pas d'entre-deux. Une demande se montre
 * en entier. Un texte qui commence par « rien » n'en est une que si la suite lui réclame quelque chose (« sauf », « il
 * manque », « ton oui », une question, un verbe) ; sinon c'est une remarque : elle se lit dans la fiche, sans attendre personne.
 */
const VIDE = /^(?:rien|neant|non|aucune?(?: (?:question|demande|urgence))?|pas de (?:question|demande)s?|pas encore rempli)(?: (?:pour (?:l'instant|le moment)|en ce moment|a (?:demander|signaler)|aujourd'hui|de (?:plus|nouveau|neuf|bloquant|presse|special)|d'urgent))*$/;
const RESERVE = /\b(?:sauf|hormis|excepte|a part|juste|seulement|simplement|mais|sinon|par contre|faut|manque|besoin|attends?|merci de)\b/;
const A_LUI = /\?|\b(?:tu|te|ton|ta|tes|toi)\b|\bt'|^(?!(?:notre|votre|autre|entre|contre|hier|premier|dernier)\b)[a-z]+(?:er|ir|re)\b/;
const nu = (t) => sansAccent(t).replace(/’/g, "'").replace(/[*_`]/g, '').replace(/^[\s–—-]+|[\s.!–—-]+$/g, '').replace(/\s+/g, ' ');
const commenceParRien = (t) => /^(?:rien|neant|non|aucune?)\b(?! bloquant)/.test(nu(t));
function reclame(dit) {
  const phrases = dit.split(/(?<=[.!;])\s+/).map(nu).filter((p) => p && !VIDE.test(p));
  if (!phrases.length) return false;
  if (!commenceParRien(dit)) return true;
  if (phrases.some((p) => RESERVE.test(p))) return true;
  // « rien. (Il a répondu : …) » : ce qui est entre parenthèses raconte
  return nu(dit).replace(/\([^)]*\)/g, ' ').split(/(?<=[.!;])\s+/).map(nu).some((p) => p && !VIDE.test(p) && A_LUI.test(p));
}
export function demandes(dit) {
  if (!reclame(dit)) return [];
  // « 1. … 2. … » : une ligne chacune, seulement si les numéros se suivent (« la version 5. Et… » n'en est pas un)
  const suite = [];
  let reste = dit.normalize('NFC').trim();
  for (let n = 1, ou; (ou = new RegExp(`${n > 1 ? '\\s' : '^'}${n}\\.\\s+(?=\\S)`).exec(reste)); n++) {
    suite.push(reste.slice(0, ou.index));
    reste = reste.slice(ou.index + ou[0].length);
  }
  // rien n'est retiré, pas même un numéro d'envoi (« ton oui pour fusionner … »)
  return [...suite, reste].map((q) => majuscule(propre(q))).filter(Boolean);
}
/** Ce qui suit « rien » sans rien demander. */
const remarque = (dit) => (reclame(dit) ? '' : dit.split(/(?<=[.!;])\s+/).filter((p) => nu(p) && !VIDE.test(nu(p))).map(propre).join(' '));

/** « - **État** : terminé, 30/12 12 h 10 » : ce qu'un agent dit de lui-même (REGLES.md, « J'ai terminé »). */
const ETAT = /^\s*[-*•]?\s*\**\s*[ée]tat\s*(?::\s*\**|\**\s*:)\s*(.+)$/iu;
function etatDit(ligne, fuseau, maintenant) {
  const dit = ETAT.exec(ligne.normalize('NFC'))?.[1].replace(/\*/g, '').trim();
  if (!dit) return null;
  const d = /(\d{1,2})\/(\d{1,2}),?\s+(?:à\s+)?(\d{1,2})\s?h(?:\s?(\d{2}))?/.exec(dit);
  const t = d ? instant(+d[1], +d[2], +d[3], +(d[4] ?? 0), fuseau, maintenant) : null;
  const mot = sansAccent(dit);
  const quoi = /^(?:termine|fini)/.test(mot) ? 'fini' : /^(?:au travail|en cours|reprise?)\b/.test(mot) ? 'travaille' : 'arret';
  return { genre: quoi, t, texte: majuscule(propre(d ? dit.replace(d[0], '') : dit).replace(/[\s,]+$/, '')) };
}

/** La ligne « À demander à … », avec ou sans tiret, gras ou titre : un détail de mise en forme ne cache pas une demande. */
const DEMANDE = /^\s*(?:[-*•]\s+|#{3,}\s*)?\**\s*(à demander à\s+([^:*]+?))\s*(?::\s*\**|\*+\s*(?:\([^)]*\)\s*)?:?|$)\s*(.*)$/iu;

/** Le rapport commun : une rubrique par poste, ses points, et ce que chacune demande au patron. */
export function lireRapport(texte, { fuseau, maintenant }) {
  let patron = null;
  const rubriques = texte.replace(/\r\n/g, '\n').split(/^## /m).slice(1).map((bloc) => {
    const [titre, ...lignes] = bloc.split('\n');
    const corps = lignes.join('\n');
    const d = /(?:[ÉE]crit|[Mm]is(?:e)? à jour) le (\d{1,2})\/(\d{1,2}),?\s+(\d{1,2})\s?h\s?(\d{2})?/.exec(corps);
    const points = [];
    const questions = [];
    const autres = [];
    let etat = null;
    for (let i = 0; i < lignes.length; i++) {
      const d = DEMANDE.exec(lignes[i]);
      if (!d && !etat && (etat = etatDit(lignes[i], fuseau, maintenant))) continue;
      if (!d) {
        autres.push(lignes[i]);
        continue;
      }
      patron ??= d[2].trim();
      // sous un titre, tout ce qui suit ; sinon jusqu'à la rubrique suivante
      const fin = /^\s*#/.test(lignes[i]) ? /^#/ : /^(?:#|[-*•] \*\*)/;
      const dit = [d[3]];
      while (i + 1 < lignes.length && !fin.test(lignes[i + 1])) dit.push(lignes[++i]);
      const tout = dit.join(' ').replace(/\s+/g, ' ').trim();
      questions.push(...demandes(tout));
      if (remarque(tout)) points.push({ etiquette: 'À savoir', texte: remarque(tout) });
    }
    for (const p of autres.join('\n').split(/\n(?=- )/)) {
      const l = /^- \*\*([^*]+)\*\*\s*(?:\([^)]*\)\s*)?:?\s*([\s\S]*)$/.exec(p.trim());
      if (!l) continue;
      const etiquette = l[1].replace(/\s*:$/, '').trim();
      const dit = l[2].replace(/\s+/g, ' ').trim();
      points.push({ etiquette, texte: court(dit, 260) });
    }
    return {
      titre: titre.trim(),
      ecrit: d ? instant(+d[1], +d[2], +d[3], +(d[4] ?? 0), fuseau, maintenant) : etat?.t ?? null,
      etat,
      points,
      questions,
    };
  });
  return { patron, rubriques };
}

const motif = (m) => new RegExp(`^${m.split('*').map((x) => x.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*')}$`);

/** À qui est cette branche ? Le motif le plus précis gagne. */
export function auteurDeBranche(branche, equipe) {
  let choix = null;
  for (const p of equipe)
    for (const m of p.branches ?? [])
      if (motif(m).test(branche) && (!choix || m.length > choix.m.length)) choix = { m, cle: p.cle };
  return choix?.cle ?? null;
}

/** Un envoi sur la branche commune ne dit son auteur que s'il signe : « Vérificateur : … », « rapport du testeur ». */
function auteurDEnvoi(titre, equipe) {
  const t = sansAccent(titre);
  return (
    equipe.find((p) => p.signatures?.some((s) => {
      const q = sansAccent(s);
      return t.startsWith(`${q} : `) && q === sansAccent(p.poste) || t.includes(`rapport du ${q}`) || t.includes(`par le ${q}`);
    }))?.cle ?? null
  );
}

/** Une même phrase écrite sur plusieurs cartes à la même heure ne se dit qu'une fois. */
function regrouper(nouvelles) {
  const suite = [];
  for (const n of nouvelles) {
    const deja = n.carte && suite.find((x) => x.carte && x.t === n.t && x.genre === n.genre && x.texte === n.texte);
    if (deja) deja.carte += `, ${n.carte}`;
    else suite.push({ ...n });
  }
  return suite;
}

/** À qui est cette rubrique ? La signature la plus longue gagne : « Testeur Windows » n'est pas au testeur. */
function aQui(titre, equipe) {
  const t = sansAccent(titre);
  let choix = null;
  for (const p of equipe)
    for (const s of (p.signatures ?? []).map(sansAccent))
      if (t.startsWith(s) && !/^[\p{L}\d]/u.test(t.slice(s.length)) && !(choix?.s.length >= s.length)) choix = { s, cle: p.cle };
  return choix?.cle ?? null;
}

const parDate = (a, b) => b.t - a.t || Number(b.precis) - Number(a.precis);

/** Les réveils d'un agent qui passe une fois par heure (`reveil: { minute, heures? }`) : le prochain, et les derniers passés. */
function reveils({ minute, heures }, fuseau, maintenant) {
  const H = 3600_000;
  const lire = new Intl.DateTimeFormat('en-GB', { timeZone: fuseau, hour: 'numeric', minute: 'numeric', hourCycle: 'h23' });
  const la = (t) => Object.fromEntries(lire.formatToParts(t).map((x) => [x.type, Number(x.value)]));
  const debutHeure = Math.floor(maintenant / 60_000) * 60_000 - la(maintenant).minute * 60_000;
  const tous = Array.from({ length: 73 }, (_, i) => debutHeure + (i - 48) * H + minute * 60_000)
    .filter((t) => !Array.isArray(heures) || heures.includes(la(t).hour));
  return { prochain: tous.find((t) => t > maintenant) ?? null, passes: tous.filter((t) => t <= maintenant) };
}

const PATIENCE = 25 * 60_000; // le temps de lire, avant d'écrire sa première ligne
/**
 * Celui qui dort entre deux réveils n'est pas en panne. `manque` : le premier réveil où il aurait dû prendre une carte qui
 * l'attendait, quand il en a laissé passer deux sans un mot.
 */
function sommeil(p, cartes, deSignature, derniere, maintenant, fuseau) {
  if (!Number.isInteger(p.reveil?.minute) || p.reveil.minute < 0 || p.reveil.minute > 59) return null;
  const { prochain, passes } = reveils(p.reveil, fuseau, maintenant);
  const attentes = cartes.flatMap((c) => {
    const depuis = (genre) => Math.max(0, ...c.journal.filter((l) => l.precis && l.genre === genre).map((l) => l.t));
    if (c.statut === 'a-corriger' && deSignature(c.pour) === p.cle) return [depuis('renvoyee')];
    const rendue = depuis('rendue');
    const vue = c.journal.some((l) => l.precis && l.t >= rendue && deSignature(l.qui) === p.cle);
    return c.statut === 'a-verifier' && p.juge && rendue && !vue ? [rendue] : [];
  }).filter(Boolean);
  const manques = attentes.length
    ? passes.filter((t) => t > Math.max(Math.min(...attentes), derniere?.precis ? derniere.t : 0) && maintenant - t > PATIENCE)
    : [];
  return { prochain, manque: manques.length >= 2 ? manques[0] : null };
}

/**
 * Une carte qui change de mains : rendue, elle va à celui qui l'a déjà jugée, sinon au premier qui juge (`juge` dans les
 * réglages) ; renvoyée, elle revient à celui qui l'avait rendue, sinon à celui dont elle porte le nom.
 */
function passage(e, cartes, equipe, deSignature) {
  if (!e.cle || (e.genre !== 'rendue' && e.genre !== 'renvoyee')) return null;
  const carte = cartes.find((c) => c.id === e.cartes[0]);
  const avant = carte.journal.filter((l) => l.precis && l.t < e.t).sort((a, b) => b.t - a.t);
  const dernier = (genres, bon) =>
    avant.filter((l) => genres.includes(l.genre)).map((l) => deSignature(l.qui)).find((cle) => cle && cle !== e.cle && bon(cle));
  const juges = equipe.filter((p) => p.juge).map((p) => p.cle);
  // le dernier renvoi va à celui que la carte nomme maintenant : l'auteur, ou le correcteur
  const encoreLa = carte.statut === 'a-corriger' && !carte.journal.some((l) => l.precis && l.t > e.t && l.genre !== 'note');
  const a = e.genre === 'rendue'
    ? dernier(['renvoyee', 'bonne'], (cle) => juges.includes(cle)) ?? juges.find((cle) => cle !== e.cle)
    : (encoreLa && deSignature(carte.pour)) || (dernier(['rendue'], () => true) ?? deSignature(carte.auteur ?? '') ?? deSignature(carte.pour));
  return a && a !== e.cle ? { t: e.t, genre: e.genre, de: e.cle, a, cartes: e.cartes, titre: carte.titre, texte: e.texte } : null;
}

/**
 * Tout ce que la fenêtre montre.
 * `frais` : une nouvelle récente. Ça ne prouve pas qu'il travaille en ce moment, et la fenêtre ne le dit pas.
 */
export function calculer({ cartes: lues, rapport, commits = [], envois = [], arret = false }, reglages, maintenant) {
  const equipe = reglages.equipe;
  const deSignature = (qui) =>
    equipe.find((p) => p.signatures?.some((s) => sansAccent(s) === sansAccent(qui)))?.cle ?? null;
  const cartes = lues.map((c) => ({ ...c, journal: journalVrai(c, c.passe, deSignature) }));
  const limite = reglages.minutesSansNouvelles * 60_000;
  // Une heure écrite un peu en avance ne donne pas « dans 3 min ».
  const borne = (t) => Math.min(t, maintenant);
  // Le modèle du moment ne remplace jamais le nom du personnage.
  const noms = equipe.filter((p) => p.modele);
  const nommer = (t) =>
    noms.reduce((x, p) => x.replaceAll(`${p.modele}, l'${p.poste}`, `${p.nom}, l'${p.poste}`).replaceAll(p.modele, p.nom), t);

  const preuves = (c) => [
    ...c.journal.filter((l) => l.precis).map((l) => l.t),
    ...commits.filter((e) => cite(e.titre, c.id)).map((e) => e.t),
    ...envois.filter((e) => cite(e.branche, c.id)).map((e) => e.t),
    0,
  ];
  const derniereTrace = new Map(cartes.map((c) => [c.id, Math.max(...preuves(c))]));

  const personnes = equipe.map((p) => {
    const siennes = [];
    for (const c of cartes)
      for (const l of c.journal)
        if (deSignature(l.qui) === p.cle)
          siennes.push({ t: borne(l.t), precis: l.precis, genre: l.genre, texte: nommer(l.texte), carte: c.id, source: 'carte' });
    for (const e of commits)
      if (auteurDEnvoi(e.titre, equipe) === p.cle)
        siennes.push({ t: borne(e.t), precis: true, genre: 'note', texte: nommer(court(e.titre)), source: 'envoi' });
    for (const e of envois)
      if (auteurDeBranche(e.branche, equipe) === p.cle)
        siennes.push({ t: borne(e.t), precis: true, genre: 'note', texte: `Code envoyé sur ${e.branche}`, source: 'envoi' });

    const signe = (t) => p.signatures?.some((s) => sansAccent(t).startsWith(sansAccent(s)));
    const rubrique = rapport.rubriques.find((r) => aQui(r.titre, equipe) === p.cle) ?? null;
    let points = rubrique?.points ?? [];
    if (rubrique?.ecrit) siennes.push({ t: borne(rubrique.ecrit), precis: true, genre: 'note', texte: 'Sa partie du rapport', source: 'rapport' });

    // Celui qui n'écrit pas lui-même : ce que les autres disent de lui, à l'heure de leur rubrique.
    let rapportePar = null;
    if (p.modele && !rubrique)
      for (const r of rapport.rubriques)
        for (const pt of r.points)
          if (sansAccent(pt.etiquette).startsWith(sansAccent(p.modele)) || signe(pt.etiquette)) {
            rapportePar = r.titre;
            points = [...points, { etiquette: '', texte: pt.texte }];
            siennes.push({ t: borne(r.ecrit ?? 0), precis: Boolean(r.ecrit), genre: 'note', texte: nommer(pt.texte), source: 'rapport' });
          }
    siennes.sort(parDate);
    const derniere = siennes.find((n) => n.precis && n.t > 0) ?? siennes[0] ?? null;

    // Sa tâche : la carte « en-cours » à son nom qui a bougé en dernier ; sinon la dernière qu'il a dit prendre et n'a
    // pas finie. Écrire sur une autre carte ne la lui retire pas ; qu'elle change de mains, si.
    const enCours = cartes
      .filter((c) => c.statut === 'en-cours' && deSignature(c.pour) === p.cle)
      .sort((a, b) => derniereTrace.get(b.id) - derniereTrace.get(a.id));
    const prises = cartes
      .filter((c) => !enCours.includes(c) && c.statut !== 'validee')
      .map((c) => ({ c, prise: c.journal.filter((l) => l.genre !== 'note' && deSignature(l.qui) === p.cle).sort(parDate)[0] }))
      .filter(({ c, prise }) => prise?.genre === 'prise' && !c.journal.some((l) => l.t > prise.t && ['rendue', 'renvoyee', 'validee'].includes(l.genre)))
      .sort((a, b) => parDate(a.prise, b.prise))
      .map(({ c }) => c);
    const ouvertes = enCours.length ? enCours : prises;
    const tache = ouvertes[0] ?? null;
    // Ce qui l'attend : les cartes à son nom que quelqu'un peut prendre maintenant.
    const pretes = cartes.filter((c) => !c.quand && deSignature(c.pour) === p.cle && (['en-cours', 'a-corriger', 'a-verifier'].includes(c.statut) ||
      (c.statut === 'a-faire' && (c.apres ?? []).every((id) => { const x = cartes.find((y) => y.id === id); return !x || x.statut === 'validee'; }))));
    const missions = p.modele ? (cartes.find((c) => c.missions)?.missions ?? null) : null;

    const frais = Boolean(derniere?.precis) && maintenant - derniere.t < limite;
    return {
      cle: p.cle, nom: p.nom, poste: p.poste, modele: p.modele ?? null, vide: p.allure === 'vide' || p.chef === true, // le chef d'atelier n'a pas de carte à lui
      tache: tache && { id: tache.id, titre: nommer(tache.titre), fichier: tache.fichier },
      autres: ouvertes.slice(1).map((c) => ({ id: c.id, titre: nommer(c.titre) })),
      derniere,
      frais,
      pretes: pretes.map((c) => c.id),
      dit: rubrique?.etat ? { ...rubrique.etat, t: rubrique.etat.t && borne(rubrique.etat.t) } : null,
      // sa dernière trace sur une carte : une heure de rapport ne prouve pas un travail
      prise: Math.max(0, ...siennes.filter((n) => n.precis && n.genre === 'prise').map((n) => n.t)),
      oeuvre: Math.max(0, ...siennes.filter((n) => n.precis && n.source !== 'rapport').map((n) => n.t)),
      // au milieu d'une tâche, un long silence n'est pas du sommeil
      sommeil: tache || frais ? null : sommeil(p, cartes, deSignature, derniere, maintenant, reglages.fuseau),
      nouvelles: regrouper(siennes)
        .filter((n) => n.precis && n.source !== 'rapport')
        // l'envoi d'une carte double la ligne de son journal
        .filter((n) => n.source !== 'envoi' || !siennes.some((m) => m.source === 'carte' && Math.abs(m.t - n.t) < 4 * 60_000))
        .slice(0, 4),
      points: points.map((x) => ({ etiquette: nommer(x.etiquette), texte: nommer(x.texte) })),
      rapportePar,
      rapport: rubrique?.ecrit ? borne(rubrique.ecrit) : null,
      questions: rubrique?.questions.map(nommer) ?? [],
      missions,
      bilan: bilan(p.cle, cartes, deSignature, maintenant),
    };
  });

  // Ce qui attend le patron : les questions du rapport, puis les cartes arrêtées sur lui.
  const patron = rapport.patron;
  const questions = rapport.rubriques.flatMap((r) => r.questions.map((texte) => ({
    cle: aQui(r.titre, equipe),
    qui: r.titre, texte: nommer(texte), ecrit: r.ecrit,
  })));
  const enAttente = cartes.filter((c) => c.statut.startsWith('attend') && !c.quand).map((c) => {
    const posee = c.journal.filter((l) => l.genre === 'question').sort(parDate)[0];
    return { id: c.id, cle: deSignature(c.pour), titre: nommer(c.titre), fichier: c.fichier, depuis: posee?.t ?? 0, demande: posee ? nommer(posee.texte) : null };
  });

  // Leurs échanges : seulement ce qui est écrit dans les journaux, à l'heure écrite. Une même phrase sur plusieurs cartes ne compte qu'une fois.
  const echanges = [];
  const lignes = cartes
    .flatMap((c) => c.journal.filter((l) => l.precis && l.genre !== 'note').map((l) => ({ ...l, carte: c.id })))
    .sort((a, b) => b.t - a.t || a.carte.localeCompare(b.carte));
  for (const l of lignes) {
    const cle = deSignature(l.qui);
    const deja = echanges.find((e) => e.t === borne(l.t) && e.genre === l.genre && e.qui === l.qui && e.texte === nommer(l.texte));
    if (deja) {
      if (!deja.cartes.includes(l.carte)) deja.cartes.push(l.carte);
    } else echanges.push({ t: borne(l.t), cle, qui: l.qui, genre: l.genre, cartes: [l.carte], texte: nommer(l.texte) });
    if (echanges.length > 30) break;
  }

  // Un poste que les réglages ne connaissent pas se voit quand même.
  const inconnus = new Map();
  const inconnu = (nom) => {
    const cle = sansAccent(nom);
    if (!cle || equipe.some((p) => p.signatures?.some((s) => cle.startsWith(sansAccent(s))))) return null;
    if (!inconnus.has(cle)) inconnus.set(cle, { nom: majuscule(nom), ecrit: null, cartes: [] });
    return inconnus.get(cle);
  };
  for (const r of rapport.rubriques) Object.assign(inconnu(r.titre) ?? {}, { ecrit: r.ecrit && borne(r.ecrit) });
  for (const c of cartes) if (c.statut !== 'validee') inconnu(c.pour)?.cartes.push(c.id);

  const combien = (s) => cartes.filter((c) => c.statut === s && !c.quand).length;
  return {
    arret, cartes, envois: envois.map((e) => ({ t: e.t, branche: e.branche })), dernierEnvoi: commits[0]?.t ?? null, // pour le chef d'atelier
    patron, personnes, inconnus: [...inconnus.values()], questions, enAttente, rubriques: rapport.rubriques.map((r) => r.titre), echanges: echanges.slice(0, 30),
    passages: echanges.map((e) => passage(e, cartes, equipe, deSignature)).filter(Boolean).map((p) => ({ ...p, titre: nommer(p.titre) })),
    comptes: {
      total: cartes.length, validees: combien('validee'), aVerifier: combien('a-verifier'),
      aCorriger: combien('a-corriger'), enCours: combien('en-cours'), aFaire: combien('a-faire'),
    },
  };
}

const SEMAINE = 7 * 24 * 3600_000;
/** Ce que ses cartes ont donné sur sept jours : rendues, jugées, bonnes du premier coup, renvoyées ; et celles qu'il a jugées. */
function bilan(cle, cartes, deSignature, maintenant) {
  const b = { rendues: 0, jugees: 0, premierCoup: 0, renvoyees: 0, aJuge: 0 };
  for (const c of cartes) {
    const j = c.journal.filter((l) => l.precis).sort((x, y) => x.t - y.t);
    if (j.some((l) => ['validee', 'renvoyee', 'bonne'].includes(l.genre) && deSignature(l.qui) === cle && maintenant - l.t < SEMAINE)) b.aJuge += 1;
    const siennes = j.filter((l) => l.genre === 'rendue' && deSignature(l.qui) === cle && maintenant - l.t < SEMAINE);
    if (!siennes.length) continue;
    b.rendues += 1;
    // un renvoi est pour celui qui avait rendu la carte juste avant
    const renvois = j.filter((l, i) => l.genre === 'renvoyee' && deSignature(j.slice(0, i).findLast((x) => x.genre === 'rendue')?.qui ?? '') === cle && maintenant - l.t < SEMAINE);
    b.renvoyees += renvois.length;
    const premiere = j.find((l) => l.genre === 'rendue');
    if (c.statut !== 'validee' && !renvois.length) continue;
    b.jugees += 1;
    if (c.statut === 'validee' && deSignature(premiere.qui) === cle && !j.some((l) => l.genre === 'renvoyee')) b.premierCoup += 1;
  }
  return b;
}

/** « 12 min », « 2 h 10 », « 3 jours ». */
export function duree(ms) {
  const min = Math.floor(ms / 60_000);
  if (min < 60) return `${min} min`;
  if (min < 1440) return `${Math.floor(min / 60)} h${min % 60 ? ` ${String(min % 60).padStart(2, '0')}` : ''}`;
  const j = Math.floor(min / 1440);
  return `${j} jour${j > 1 ? 's' : ''}`;
}

/** La phrase sous le nom. Jamais « il travaille » : GitHub ne le dit pas. */
export function phraseDeNouvelle(p, maintenant, heure = null) {
  if (p.vide) return '';
  if (p.sommeil && heure) {
    if (p.sommeil.manque) return `attendu depuis ${heure(p.sommeil.manque)}`;
    if (p.sommeil.prochain) return `dort, revient vers ${heure(p.sommeil.prochain)}`;
  }
  if (!p.derniere) return 'aucune nouvelle';
  if (!p.derniere.precis) return 'pas de nouvelle datée';
  if (maintenant - p.derniere.t < 60_000) return 'dernière nouvelle à l’instant';
  const d = duree(maintenant - p.derniere.t);
  return p.frais ? `dernière nouvelle il y a ${d}` : `pas de nouvelles depuis ${d}`;
}
