#!/usr/bin/env node
/**
 * Le verdict de l'essai, avec les seuils écrits AVANT les mesures (docs/specs/essai-strata-qwen4.md, étape 4).
 *
 *   node tests/essai-strata/verdict.mjs --a a.json[,a2.json] --b b.json[,b2.json] [--c c.json]
 *     --froid-a 78 --froid-b 40 --ram-libre-b 12 --plantages-b 0 --hors-pc-b non
 *
 * a, b, c : résultats de `banc.mjs`, les mêmes demandes et le même nombre de passages. Les valeurs qu'aucun
 * fichier ne contient sont données à la main ; une valeur absente donne « pas vérifié », jamais « bon ».
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mediane } from './contexte.mjs';

export const SEUILS = Object.freeze({ foisPlusRapide: 2, reussitesPerdues: 2, ramLibreGo: 8, margeC: 0.15 });

/** Un ou plusieurs fichiers du banc, réunis : réussites moyennes par passage, réponses cassées, durée médiane. */
export function lireBanc(fichiers) {
  const demandes = new Map();
  let passages = null;
  for (const donnees of fichiers) {
    if (passages !== null && passages !== donnees.passages.length) throw new Error('Nombre de passages différent entre les fichiers.');
    passages = donnees.passages.length;
    for (const passage of donnees.passages)
      for (const ligne of passage.demandes) {
        const garde = demandes.get(ligne.id) ?? { reussies: 0, cassees: 0, durees: [] };
        garde.reussies += ligne.note.reussie ? 1 : 0;
        garde.cassees += ligne.erreur ? 1 : 0;
        // Les réponses faites par règle, sans modèle, ne disent rien du moteur.
        if (ligne.jetonsParSeconde || ligne.modele) garde.durees.push(ligne.totalMs);
        demandes.set(ligne.id, garde);
      }
  }
  const toutes = [...demandes.values()];
  return {
    ids: [...demandes.keys()].sort(),
    passages,
    reussies: toutes.reduce((somme, demande) => somme + demande.reussies, 0) / passages,
    cassees: toutes.reduce((somme, demande) => somme + demande.cassees, 0) / passages,
    dureeMs: mediane(toutes.flatMap((demande) => demande.durees)),
  };
}

export function juger(a, b, faits = {}) {
  if (a.passages !== b.passages || a.ids.join() !== b.ids.join()) throw new Error('Pas les mêmes demandes ou pas le même nombre de passages : comparaison refusée.');
  const connu = (valeur, test) => (valeur === undefined || valeur === null || Number.isNaN(valeur) ? null : test(valeur));
  const deux = (x, y, test) => connu(x, (vx) => connu(y, (vy) => test(vx, vy)));
  return [
    { regle: `réponse entière au moins ${SEUILS.foisPlusRapide} fois plus rapide`, bon: deux(a.dureeMs, b.dureeMs, (x, y) => x / y >= SEUILS.foisPlusRapide), detail: a.dureeMs && b.dureeMs ? `${(a.dureeMs / b.dureeMs).toFixed(2)} fois` : '' },
    { regle: `au plus ${SEUILS.reussitesPerdues} demandes réussies de moins`, bon: a.reussies - b.reussies <= SEUILS.reussitesPerdues, detail: `${a.reussies.toFixed(1)} contre ${b.reussies.toFixed(1)}` },
    { regle: 'pas plus de réponses cassées', bon: b.cassees <= a.cassees, detail: `${a.cassees.toFixed(1)} contre ${b.cassees.toFixed(1)}` },
    { regle: 'chargement à froid pas plus long', bon: deux(faits.froidA, faits.froidB, (x, y) => y <= x), detail: `${faits.froidA ?? '?'} s contre ${faits.froidB ?? '?'} s` },
    { regle: `au moins ${SEUILS.ramLibreGo} Go de mémoire vive libres`, bon: connu(faits.ramLibreB, (go) => go >= SEUILS.ramLibreGo), detail: `${faits.ramLibreB ?? '?'} Go` },
    { regle: 'aucun plantage', bon: connu(faits.plantagesB, (nombre) => nombre === 0), detail: `${faits.plantagesB ?? '?'}` },
    { regle: 'rien d’envoyé hors du PC', bon: connu(faits.horsPcB, (reponse) => reponse === 'non'), detail: `${faits.horsPcB ?? '?'}` },
  ];
}

export function conclusion(regles, b, c) {
  const ratees = regles.filter((regle) => regle.bon === false);
  if (ratees.length) return `ON NE LE BRANCHE PAS : ${ratees.map((regle) => regle.regle).join(' ; ')}.`;
  const inconnues = regles.filter((regle) => regle.bon === null);
  if (inconnues.length) return `PAS DE VERDICT, il manque une mesure : ${inconnues.map((regle) => regle.regle).join(' ; ')}.`;
  if (c && c.dureeMs <= b.dureeMs * (1 + SEUILS.margeC) && c.reussies >= b.reussies * (1 - SEUILS.margeC) && c.cassees <= b.cassees)
    return 'ON LE BRANCHE, mais avec llama.cpp (C) : aussi bon à 15 % près, et plus établi. Vérifie C avec les mêmes règles.';
  return 'ON LE BRANCHE.';
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const lire = (nom) => {
    const place = process.argv.indexOf(`--${nom}`);
    return place > 0 ? process.argv[place + 1] : undefined;
  };
  const nombre = (nom) => (lire(nom) === undefined ? undefined : Number(lire(nom)));
  const banc = (nom) => (lire(nom) ? lireBanc(lire(nom).split(',').map((fichier) => JSON.parse(readFileSync(fichier, 'utf8')))) : null);
  const [a, b, c] = [banc('a'), banc('b'), banc('c')];
  if (!a || !b) throw new Error('Il faut --a et --b.');
  const regles = juger(a, b, { froidA: nombre('froid-a'), froidB: nombre('froid-b'), ramLibreB: nombre('ram-libre-b'), plantagesB: nombre('plantages-b'), horsPcB: lire('hors-pc-b') });
  for (const { regle, bon, detail } of regles) console.log(`${bon === null ? '?   ' : bon ? 'oui ' : 'NON '} ${regle} (${detail})`);
  console.log(`\n${conclusion(regles, b, c)}`);
}
