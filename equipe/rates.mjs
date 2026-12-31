/**
 * Les ratés de Jarvis qui reviennent, sans une phrase de Dylan (carte 11b).
 *
 *   node equipe/rates.mjs                                   la liste, le plus fréquent d'abord
 *   node equipe/rates.mjs --corrige <id> "ce qui marche"    une fois la correction validée : Jarvis le dira à Dylan
 *
 * Avant de corriger : reproduis le raté avec une phrase INVENTÉE qui échoue pareil, corrige la cause, garde cette phrase
 * comme essai. Pas reproduit : écris-le sur ta carte, ne devine pas. Ses vraies phrases ne sont pas ici : il faut son oui.
 */
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const place = args.indexOf('--dossier');
const base = place >= 0 ? args.splice(place, 2)[1] : 'C:\\dev\\jarvis-data';
const lire = (nom) => {
  const fichier = join(base ?? '', nom);
  if (!existsSync(fichier)) return [];
  const lu = JSON.parse(readFileSync(fichier, 'utf8').replace(/^\uFEFF/, ''));
  if (!Array.isArray(lu)) throw new Error(`${nom} illisible`);
  return lu;
};

const taches = lire('rates-pour-l-equipe.json');
if (args[0] === '--corrige') {
  const [, id, quoi] = args;
  if (!taches.some((one) => one.id === id) || !quoi?.trim() || quoi.length > 160) {
    console.error('Il faut l’identifiant d’un raté de la liste, et une phrase courte (160 lettres au plus) que Dylan comprendra.');
    process.exit(1);
  }
  const fichier = join(base, 'rates-corriges.json');
  writeFileSync(`${fichier}.tmp`, `${JSON.stringify([...lire('rates-corriges.json'), { id, le: new Date().toISOString(), quoi: quoi.trim() }], null, 2)}\n`, 'utf8');
  renameSync(`${fichier}.tmp`, fichier);
  console.log('Noté. Si ce raté revient, il reviendra dans la liste.');
} else if (!taches.length) console.log('Aucun raté qui revient.');
else for (const one of taches) console.log(`- ${one.id}, ${one.fois} fois${one.revenu ? ', REVENU après une correction' : ''} : ${one.titre} (${one.genre}, ${one.equipe}${one.outils.length ? `, ${one.outils.join(', ')}` : ''} ; du ${one.premier} au ${one.dernier})`);
