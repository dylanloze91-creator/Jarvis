/**
 * Ce que sait faire chaque sorte d'IA, et ce qu'il manque à une IA pour un poste. Pur : la fenêtre s'en sert pour prévenir,
 * le gardien pour refuser. C'est écrit ici et pas dans les réglages : c'est notre code qui donne ces moyens, ou pas.
 */
export const SAIT = {
  claude: ['lire', 'coder', 'seul'],
  jarvis: ['pc'],
  cle: [],
};
/** Les moyens qui comptent pour un poste, dans l'ordre où ils se montrent. */
export const MOYENS = { lire: 'Lire les fichiers du projet', coder: 'Écrire et essayer du code', seul: 'Se réveiller et travailler sans toi' };
const DEMANDE = { lire: 'lire les fichiers du projet', coder: 'écrire du code', seul: 'se réveiller sans toi' };

export const manques = (sorte, besoins = []) => besoins.filter((b) => !(SAIT[sorte] ?? []).includes(b));
const liste = (mots) => mots.join(', ').replace(/, ([^,]*)$/, ' et $1');
/** « Ce poste demande de lire les fichiers du projet et d'écrire du code : Mistral ne sait pas le faire. » `null` : rien ne manque. */
export function phraseManques(nom, sorte, besoins) {
  const m = manques(sorte, besoins);
  return m.length ? `Ce poste demande de ${liste(m.map((x) => DEMANDE[x])).replace(/ de é/g, ' d’é')} : ${nom} ne sait pas le faire.`.replace('de écrire', 'd’écrire') : null;
}
/** Un poste décidé avant qu'on le demande : tout, par prudence. */
export const besoinsDe = (p) => (p.etape === 'entretien' ? [] : p.besoins ?? ['lire', 'coder', ...(p.reveil ? ['seul'] : [])]);
