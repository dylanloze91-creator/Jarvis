/**
 * Ce qui bloque l'équipe (carte 11d) : le chef d'atelier va se placer devant celui que ça arrête. Pur, sans modèle.
 * Mêmes règles que Jarvis (`packages/core/src/equipe/blocages.ts`), et les mêmes dix situations d'essai. Un travail long
 * n'est pas un blocage ; ce qui est mesuré sur ce PC passe avant ce qu'on lit sur les cartes ; dans le doute, rien.
 * Le bureau ne mesure pas la carte graphique et ne voit pas la pause dite à Jarvis : l'apprenti sans mission se dit dans le topo.
 */
import { cite, sansAccent } from './lecture.js';

const HEURE = 3600_000;
export const SILENCE = 1.5 * HEURE;
export const SILENCE_AU_TRAVAIL = 2.25 * HEURE; // les règles laissent deux heures entre deux nouvelles à qui se dit au travail
export const EN_COURS_MAX = 6 * HEURE;
export const A_VERIFIER_MAX = 12 * HEURE;
export const QUESTION_MAX = 3 * HEURE;
export const RENVOIS_MAX = 3;
const RANG = ['a-corriger', 'en-cours', 'a-verifier', 'a-faire'];

const nom = (c) => `« ${c.titre.replace(/[«»]/g, '').replace(/\s+/g, ' ').trim()} »`;
const reste = (n) => (n > 0 ? ` et ${n} autre${n > 1 ? 's' : ''}` : '');

/** Deux contrôleurs qui refusent la même version : un seul renvoi. */
function renvois(carte) {
  let n = 0;
  let refus = null;
  for (const l of [...carte.journal].sort((a, b) => a.t - b.t)) {
    if (l.genre !== 'renvoyee') refus = l.qui === refus ? refus : null;
    else {
      if (refus === null) n += 1;
      refus = l.qui;
    }
  }
  return n;
}

/** Les cartes pas finies qui s'attendent en rond, chaque ronde une fois. */
function boucles(vivantes, parId) {
  const vues = new Set();
  const rondes = [];
  const suivre = (id, chemin) => {
    const deja = chemin.indexOf(id);
    if (deja >= 0) return void rondes.push(chemin.slice(deja));
    if (vues.has(id)) return;
    vues.add(id);
    const c = parId.get(id);
    if (c && c.statut !== 'validee' && !c.quand) for (const x of c.apres ?? []) suivre(x, [...chemin, id]);
  };
  for (const c of vivantes) suivre(c.id, []);
  return rondes;
}

/**
 * `etat` : ce que `calculer` a rendu. `etats` : ce que les étiquettes disent (`situation`), mesures de ce PC comprises.
 * Rend, du plus grave au moins grave : `{ sorte, cle, cartes, texte }` ; `cle` : la personne bloquée, ou `null`.
 */
export function blocages(etat, { etats = {}, equipe, maintenant, heure, carteLibre = null }) {
  const { cartes, envois, personnes } = etat;
  if (!envois.length) return [];
  const parId = new Map(cartes.map((c) => [c.id, c]));
  const vivantes = cartes.filter((c) => !c.quand && c.statut !== 'validee');
  const apres = (t) => heure(t).replace(/^(?=\d)/, 'après ').replace(/^(?=hier|le )/, 'depuis ');
  const a2 = (t) => heure(t).replace(/^(?=\d)/, 'à ');
  const deQui = (qui) => equipe.find((p) => p.signatures?.some((s) => sansAccent(s) === sansAccent(qui)))?.cle ?? null;
  const borne = (t) => Math.min(t, maintenant);
  const ecrite = (c) => Math.max(0, ...c.journal.filter((l) => l.precis).map((l) => borne(l.t)));
  const envoyee = (c) => Math.max(0, ...envois.filter((e) => cite(e.branche, c.id)).map((e) => borne(e.t)));
  const touchee = (c) => Math.max(ecrite(c), envoyee(c));
  const tous = [];
  const dire = (sorte, cle, ids, texte) => tous.push({ sorte, cle, cartes: ids, texte });

  // Une branche qui ne nomme aucune carte : on ne sait pas à qui elle est.
  const anonyme = Math.max(0, ...envois.filter((e) => !/^(?:claude\/equipe|main)$/.test(e.branche) && !cartes.some((c) => cite(e.branche, c.id))).map((e) => borne(e.t)));
  const lignesDe = (p, c) => c.journal.filter((l) => l.precis && deQui(l.qui) === p.cle).map((l) => borne(l.t));
  /** Il l'a rendue lui-même, ou a déjà donné son avis : c'est à l'autre contrôleur. */
  const faite = (p, c) => {
    if (c.statut !== 'a-verifier') return false;
    const rendue = Math.max(0, ...c.journal.filter((l) => l.precis && l.genre === 'rendue').map((l) => borne(l.t))) || ecrite(c);
    return Math.max(0, ...lignesDe(p, c)) >= rendue;
  };
  const patience = (p) => (p.dit?.genre === 'travaille' ? SILENCE_AU_TRAVAIL : SILENCE);
  const muets = [];
  for (const p of personnes) {
    const pretes = p.pretes.map((id) => parId.get(id)).filter((c) => !faite(p, c) && !(etat.arret && c.statut === 'a-faire'));
    if (p.vide || p.modele || !pretes.length) continue;
    // Ce PC le voit travailler, ou il attend une réponse : il n'est pas arrêté tout seul.
    if (p.mesure === 'travaille' || etats[p.cle]?.genre === 'attend') continue;
    const attendent = pretes.map((c) => ({
      c, depuis: c.statut === 'a-faire' ? Math.max(ecrite(c), ...(c.apres ?? []).map((id) => (parId.get(id) ? ecrite(parId.get(id)) : 0))) : ecrite(c),
    })).filter((x) => x.depuis).sort((x, y) => RANG.indexOf(x.c.statut) - RANG.indexOf(y.c.statut) || x.depuis - y.depuis);
    const siennes = cartes.filter((c) => deQui(c.pour) === p.cle || deQui(c.journal.filter((l) => l.precis).sort((x, y) => y.t - x.t)[0]?.qui ?? '') === p.cle);
    if (!attendent.length) continue;
    // Pas `derniere` : les branches de l'équipe y sont toutes données au même.
    const occupe = vivantes.some((c) => c.statut === 'en-cours' && deQui(c.pour) === p.cle);
    const vu = Math.max(0, p.dit?.t ?? 0, p.rapport ?? 0, ...cartes.flatMap((c) => lignesDe(p, c)), ...siennes.map(envoyee), occupe ? anonyme : 0);
    if (!vu) continue;
    const depuis = Math.max(vu, Math.min(...attendent.map((x) => x.depuis)));
    if (maintenant - depuis > patience(p)) muets.push({ p, vu, carte: attendent[0].c, autres: attendent.length - 1 });
  }
  const dernier = Math.max(0, ...envois.map((e) => borne(e.t)), ...(etat.dernierEnvoi ? [borne(etat.dernierEnvoi)] : []), ...personnes.filter((p) => p.derniere?.precis).map((p) => p.derniere.t));
  const arretee = muets.length > 0 && maintenant - dernier > Math.max(...personnes.filter((p) => !p.vide).map(patience)) && !personnes.some((p) => p.mesure === 'travaille');
  if (arretee) dire('equipe', muets[0].p.cle, muets.map((x) => x.carte.id), `Toute l’équipe est arrêtée : plus un signe de personne ${apres(dernier)}.`);
  for (const { p, vu, carte, autres } of muets) dire('agent', p.cle, [carte.id], `Pas un signe de lui ${apres(vu)}, et ${nom(carte)}${reste(autres)} l’attend${autres ? 'ent' : ''}.`);

  for (const ronde of boucles(vivantes, parId)) {
    const [un, deux] = ronde.map((id) => parId.get(id));
    dire('croisee', deQui(un.pour), ronde, deux ? `${nom(un)} et ${nom(deux)} s’attendent ${ronde.length > 2 ? 'en rond' : 'l’une l’autre'} : personne ne peut les prendre.` : `${nom(un)} s’attend elle-même.`);
  }
  for (const c of vivantes) if (!c.statut.startsWith('attend') && renvois(c) >= RENVOIS_MAX) dire('renvois', deQui(c.pour), [c.id], `${nom(c)} a été renvoyée ${renvois(c)} fois : il lui faut une autre méthode.`);
  for (const q of etat.enAttente) if (q.depuis && maintenant - q.depuis > QUESTION_MAX) dire('question', q.cle, [q.id], `${nom(q)} attend ta réponse (question écrite ${a2(q.depuis)}).`);

  const dites = new Set(tous.flatMap((b) => b.cartes));
  for (const c of vivantes) {
    const cle = deQui(c.pour);
    const t = touchee(c);
    if (arretee || dites.has(c.id) || !t || muets.some((x) => x.p.cle === cle)) continue;
    if (c.statut === 'en-cours' && maintenant - t > EN_COURS_MAX) dire('carte', cle, [c.id], `${nom(c)} est marquée en cours, mais plus rien n’a bougé dessus ${apres(t)}.`);
    if (c.statut === 'a-verifier' && maintenant - t > A_VERIFIER_MAX) dire('carte', cle, [c.id], `${nom(c)} est finie et attend un contrôle (dernière nouvelle ${a2(t)}).`);
  }
  const apprenti = personnes.find((p) => p.modele);
  const mission = vivantes.find((c) => c.missions && c.missions.faites < c.missions.prevues && !c.statut.startsWith('attend'));
  if (apprenti && mission && carteLibre === true && !arretee && apprenti.mesure !== 'travaille' && !dites.has(mission.id) && touchee(mission) && maintenant - touchee(mission) > SILENCE)
    dire('apprenti', apprenti.cle, [mission.id], `Il n’a pas eu de mission ${apres(touchee(mission))}, alors que la carte graphique est libre.`);
  return tous;
}

/** Devant qui il se place : le premier bloqué qui a un bureau. Personne : il reste au sien. */
export const devantQui = (liste, estLa) => liste.find((b) => b.cle && estLa(b.cle)) ?? null;
