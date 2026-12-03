import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * `CLAUDE.md` a été raccourci le 4 décembre 2026 : Claude Code n'en lit que le début.
 * L'historique de chaque version est dans `docs/historique/`, un fichier par domaine.
 *
 * `claude-md-inventaire.json` est le relevé de l'ancien `CLAUDE.md` : chaque nom de fichier,
 * chaque test figé (`__golden__`) et chaque ligne qui pose une règle (« ne pas », « jamais », « aucun »).
 * Tout doit se retrouver dans le nouveau `CLAUDE.md` ou dans `docs/historique/`.
 *
 * Si une règle change sur décision de l'utilisateur : corriger le texte, puis retirer ici,
 * à la main, la ligne du relevé qui n'a plus cours. Ne jamais vider le relevé pour faire passer l'essai.
 */
const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../..');
const MAX_CLAUDE_MD = 100_000;

const lire = (chemin) => readFileSync(chemin, 'utf8').replace(/\r\n/g, '\n');
const norm = (texte) => texte.replace(/\s+/g, ' ').trim();
const empreinte = (ligne) => createHash('sha1').update(norm(ligne), 'utf8').digest('hex').slice(0, 16);

const claudeMd = lire(resolve(root, 'CLAUDE.md'));
const dossier = resolve(root, 'docs/historique');
const historique = readdirSync(dossier)
  .filter((nom) => nom.endsWith('.md'))
  .map((nom) => lire(resolve(dossier, nom)));
const tout = [claudeMd, ...historique].join('\n');
const inventaire = JSON.parse(lire(resolve(here, 'claude-md-inventaire.json')));

describe('CLAUDE.md raccourci : rien de perdu', () => {
  it('reste sous 100 000 caractères', () => {
    expect(claudeMd.length).toBeLessThan(MAX_CLAUDE_MD);
    expect(Buffer.byteLength(claudeMd, 'utf8')).toBeLessThan(MAX_CLAUDE_MD);
  });

  it('dit aux agents où écrire leur section', () => {
    const tete = claudeMd.slice(0, 2500);
    expect(tete).toContain('docs/historique/<domaine>.md');
    expect(tete).toContain('une ligne seulement');
  });

  it('renvoie à des fichiers d’historique qui existent', () => {
    const cites = [...claudeMd.matchAll(/`(docs\/historique\/[a-z-]+\.md)`/g)].map((m) => m[1]);
    expect(cites.length).toBeGreaterThanOrEqual(10);
    const absents = [...new Set(cites)].filter((chemin) => !existsSync(resolve(root, chemin)));
    expect(absents).toEqual([]);
    for (const domaine of [
      'voix',
      'developpeur',
      'laboratoire-entrainement',
      'enceintes-telephone',
      'orchestre',
      'images',
      'savoir',
      'yeux',
      'atelier',
      'impression',
    ]) {
      expect(claudeMd).toContain(`docs/historique/${domaine}.md`);
    }
  });

  it('garde chaque nom de fichier de l’ancien CLAUDE.md', () => {
    expect(inventaire.fichiers.length).toBeGreaterThan(500);
    const perdus = inventaire.fichiers.filter((nom) => !tout.includes(nom));
    expect(perdus).toEqual([]);
  });

  it('garde chaque test figé (__golden__)', () => {
    expect(inventaire.golden.length).toBeGreaterThan(0);
    const perdus = inventaire.golden.filter((nom) => !tout.includes(nom));
    expect(perdus).toEqual([]);
    expect(claudeMd).toContain('__golden__');
  });

  it('garde chaque ligne de règle « ne pas », « jamais », « aucun »', () => {
    expect(inventaire.regles.length).toBeGreaterThan(300);
    const presentes = new Set(tout.split('\n').map(empreinte));
    const perdues = inventaire.regles.filter((regle) => !presentes.has(regle.h)).map((regle) => regle.debut);
    expect(perdues).toEqual([]);
  });

  it('garde en entier, dans CLAUDE.md, les sections de règles', () => {
    for (const titre of [
      '## Ce qu’il ne faut pas casser',
      '## Revue 0.4.10 — règles ajoutées (ne pas défaire)',
      '## Micro 0.4.16 — à ne pas défaire',
      '## Voix — à ne pas défaire',
      '## Règles par chantier',
    ]) {
      expect(claudeMd).toContain(titre);
    }
    // Aucun bloc « À ne pas casser » n'est resté seulement dans l'historique.
    for (const fichier of historique) {
      expect(fichier).not.toMatch(/^À ne pas casser/m);
    }
  });
});
