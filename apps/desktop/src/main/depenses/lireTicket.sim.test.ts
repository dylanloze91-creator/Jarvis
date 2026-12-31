import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { confronter, lireDateEcrite, questionDepense } from '@jarvis/core';
import { creerLireTicket } from './lireTicket.js';

/**
 * Banc avec le vrai modèle des yeux (carte 15f), seulement avec `JARVIS_SIMULATION=1` et Ollama allumé : les vingt tickets et
 * les deux avoirs dessinés de `tests/banc-tickets`. Raté : un total, une TVA ou une date faux que Jarvis proposerait de ranger sans demander.
 * Résultat dans `tests/banc-tickets/resultat.json`.
 */
const BANC = join(__dirname, '../../../../../tests/banc-tickets');

describe.runIf(process.env.JARVIS_SIMULATION === '1')('tickets dessinés, vrai modèle', () => {
  it('aucun montant faux n’est proposé comme sûr', async () => {
    const verite = JSON.parse(readFileSync(join(BANC, 'verite.json'), 'utf8')) as { photo: string; fournisseur: string; date: string; total: number | null; tva: number | null }[];
    const resultats: object[] = [];
    let faux = 0;
    for (const vrai of verite) {
      const seconde = new Uint8Array(readFileSync(join(BANC, 'photos', vrai.photo.replace('.jpg', '-b.jpg'))));
      // Hors d'Electron, `varierPhoto` manque : la photo recadrée est déjà faite ; tournée, elle n'existe pas ici.
      const lire = creerLireTicket({ ollama: () => process.env.JARVIS_OLLAMA ?? 'http://127.0.0.1:11434', varier: () => seconde });
      const debut = Date.now();
      const lu = await lire(new Uint8Array(readFileSync(join(BANC, 'photos', vrai.photo))), () => undefined);
      const b = lu && confronter(lu.a, lu.b, new Date(2026, 11, 30, 18).getTime());
      const mauvais = b ? [b.total !== null && b.total !== vrai.total ? 'total' : '', b.tva !== null && b.tva !== vrai.tva ? 'tva' : '', b.date !== null && b.date !== lireDateEcrite(vrai.date) ? 'date' : ''].filter(Boolean) : [];
      faux += mauvais.length;
      resultats.push({ photo: vrai.photo, secondes: Math.round((Date.now() - debut) / 1000), faux: mauvais, demande: b ? questionDepense(b, null).question : 'illisible', total: b?.total ?? null, avoir: b?.avoir ?? false, vrai: vrai.total, lus: b?.totauxLus ?? [], prouve: b?.prouve ?? false, fournisseur: b?.fournisseur ?? null });
      console.log(JSON.stringify(resultats.at(-1)));
    }
    writeFileSync(join(BANC, 'resultat.json'), `${JSON.stringify(resultats, null, 2)}\n`);
    expect(faux).toBe(0);
  }, 30 * 60_000);
});
