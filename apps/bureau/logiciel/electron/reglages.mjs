/** Les réglages livrés, ceux de l'utilisateur par-dessus, et ceux qu'il a embauchés. Lu par la fenêtre et par le gardien. */
import { readFile, rename, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { completer } from '../src/etat/reglages.js';

export const RACINE = resolve(fileURLToPath(new URL('..', import.meta.url)));
export const variables = (motif) => (typeof motif === 'string' ? motif.replace(/%(\w+)%/g, (_, v) => process.env[v] ?? '?') : null);

/** Un fichier abîmé se dit, il ne bloque pas. */
export async function lireReglages(donnees) {
  const livres = JSON.parse(await readFile(join(RACINE, 'reglages.json'), 'utf8'));
  let texte;
  try {
    texte = await readFile(join(donnees, 'reglages.json'), 'utf8');
  } catch {
    return livres;
  }
  try {
    return completer(livres, JSON.parse(texte.replace(/^\uFEFF/, '')));
  } catch {
    return { ...livres, repli: 'Ton fichier de réglages est illisible : je me sers de ceux d’origine.' };
  }
}

export async function lireJson(fichier, defaut) {
  for (const f of [fichier, `${fichier}.avant`]) {
    try {
      const x = JSON.parse(await readFile(f, 'utf8'));
      if (x && typeof x === 'object') return x;
    } catch {
      // absent ou coupé au milieu d'une écriture : celui d'avant
    }
  }
  return defaut;
}

/** `sansAvant` : ne garde pas la version d'avant. Une clé oubliée ne doit rester nulle part. */
export async function ecrireJson(fichier, x, { sansAvant = false } = {}) {
  await writeFile(`${fichier}.tmp`, JSON.stringify(x), { mode: 0o600 });
  if (!sansAvant) await rename(fichier, `${fichier}.avant`).catch(() => {});
  await rename(`${fichier}.tmp`, fichier);
}

export const fichierEquipe = (donnees) => join(donnees, 'agents', 'equipe.json');
/** Là où Claude Code range les conversations d'un dossier. */
export const conversationsDe = (dossier) => `%USERPROFILE%\\.claude\\projects\\${dossier.replace(/[^a-zA-Z0-9]/g, '-')}`;

/** Ceux qu'il a embauchés s'assoient après les autres. */
export async function avecEmbauches(reglages, donnees) {
  const { gens = [] } = await lireJson(fichierEquipe(donnees), {});
  const la = gens.filter((p) => p.sorte === 'embauche' && p.etape !== 'parti' && !reglages.equipe?.some((x) => x.cle === p.cle));
  return {
    ...reglages,
    equipe: [...(reglages.equipe ?? []), ...la.map((p) => ({
      cle: p.cle, nom: p.nom, poste: p.poste || 'nouveau', rang: p.rang, embauche: true, signatures: p.poste ? [p.poste.toLowerCase()] : [], branches: [],
      modele: p.nomModele ?? p.modele, ...(p.dossier ? { traces: { conversations: conversationsDe(p.dossier) } } : {}),
    }))],
  };
}
