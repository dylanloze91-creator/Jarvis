import { describe, expect, it } from 'vitest';
import { expressTeam } from '../agent/orchestra.js';
import type { OrchestraTeam } from '../agent/orchestraTeams.js';
import { createMessage } from '../types.js';
import {
  imageAgainFollowUp,
  imageAgainRequest,
  imageJustMade,
  madeImageLabel,
  parseSidecar,
  planImageRemake,
  readImageChange,
  searchMadeImages,
  whichImage,
  withImageChange,
  type MadeImage,
} from './again.js';
import { sidecarText } from './storage.js';

/** Outils manquants, lot 3b : les images déjà faites. Demandes inventées. */
const payload = {
  prompt: 'house, red roof',
  negative_prompt: 'blurry',
  width: 1216,
  height: 832,
  steps: 28,
  cfg_scale: 5,
  sampler_name: 'DPM++ SDE',
  scheduler: 'Karras',
} as Parameters<typeof sidecarText>[0]['payload'];
const base = { project: 'vx' as const, userPrompt: 'une maison au toit rouge', payload, seed: 42, createdAt: new Date(2026, 11, 24, 14, 10) };

describe('le fichier texte à côté de l’image', () => {
  it('se relit : demande, projet, graine, modèle, taille, LoRA', () => {
    expect(parseSidecar(sidecarText({ ...base, checkpoint: 'rv.safetensors', lora: { name: 'encre', weight: 0.6 }, direct: 'complétée par Imager (règles seules)' }))).toEqual({
      request: 'une maison au toit rouge',
      project: 'vx',
      seed: 42,
      checkpoint: 'rv.safetensors',
      format: 'paysage',
      lora: { name: 'encre', weight: 0.6 },
    });
  });

  it('sur plusieurs lignes, sans modèle, envoyée telle quelle, ou depuis une photo', () => {
    expect(parseSidecar(sidecarText({ ...base, userPrompt: 'une maison\navec un jardin', direct: 'envoyée telle quelle' }).replace(/\n/g, '\r\n'))).toEqual({
      request: 'une maison\navec un jardin',
      project: 'vx',
      seed: 42,
      format: 'paysage',
      asIs: { negative: 'blurry', steps: 28, cfg: 5, sampler: 'DPM++ SDE', scheduler: 'Karras' },
    });
    expect(parseSidecar(sidecarText({ ...base, sourceImage: 'C:\\images\\141000-photo-source.jpg', fidelity: 0.45, refinedBy: 'modele' }))).toMatchObject({
      request: 'une maison au toit rouge',
      source: { path: 'C:\\images\\141000-photo-source.jpg', fidelity: 0.45 },
    });
    expect(parseSidecar('n’importe quoi')).toBeNull();
    expect(parseSidecar('Demande : \n\nPrompt : x')).toBeNull();
  });
});

describe('le changement, avec les mots de l’utilisateur', () => {
  it.each([
    ['Refais-la avec le toit jaune', 'le toit jaune'],
    ['Refais la dernière image avec un toit jaune.', 'un toit jaune'],
    ['Modifie la dernière image : le toit en jaune', 'le toit en jaune'],
    ['refait la derniere image mais en plus sombre', 'plus sombre'],
    ['Change le toit en jaune', 'le toit en jaune'],
    ['Refais-la en 16:9 s’il te plaît', '16:9'],
    ['la même en version anime', 'anime'],
    ['Refais-la sans le chien', 'sans le chien'],
    ['Refais l’image du renard en bleu', 'bleu'],
    ['Peux-tu refaire la dernière image ?', ''],
    ['Refais-la', ''],
    ['Refais la dernière image', ''],
    ['Encore une', ''],
  ])('« %s » → « %s »', (said, change) => expect(readImageChange(said)).toBe(change));

  it('une autre phrase : les mots du modèle', () => {
    expect(readImageChange('Je voudrais un toit jaune finalement')).toBeNull();
  });

  it('remplace la couleur au lieu d’en garder deux ; sinon s’ajoute à la fin', () => {
    expect(withImageChange('une maison au toit rouge', 'le toit en jaune')).toBe('une maison au toit jaune');
    expect(withImageChange('un toit en rouge sous la neige', 'le toit jaune')).toBe('un toit en jaune sous la neige');
    expect(withImageChange('une maison', 'le toit en jaune')).toBe('une maison, le toit en jaune');
    expect(withImageChange('une maison', '')).toBe('une maison');
  });
});

describe('ce qu’on redemande à Imager', () => {
  const from = { request: 'une maison au toit rouge et un chien', project: 'perso' as const, seed: 7, checkpoint: 'rv.safetensors', format: 'carre' as const };

  it('un changement garde la graine et le modèle, donc la composition', () => {
    expect(planImageRemake(from, 'le toit en jaune')).toEqual({
      request: 'une maison au toit jaune et un chien',
      negative: '',
      project: 'perso',
      seed: 7,
      checkpoint: 'rv.safetensors',
      format: 'carre',
      change: 'le toit en jaune',
    });
  });

  it('sans changement : une autre graine, sinon ce serait la même image', () => {
    expect(planImageRemake(from, '')).not.toHaveProperty('seed');
    expect(planImageRemake(from, '').request).toBe(from.request);
  });

  it('la taille, un autre rendu, une chose à retirer', () => {
    expect(planImageRemake(from, '16:9')).toMatchObject({ request: from.request, format: '16:9', seed: 7 });
    expect(planImageRemake(from, 'plus sombre, en paysage')).toMatchObject({ request: `${from.request}, plus sombre`, format: 'paysage' });
    const anime = planImageRemake(from, 'anime');
    expect(anime).not.toHaveProperty('checkpoint');
    expect(anime).not.toHaveProperty('seed');
    expect(planImageRemake(from, 'sans le chien')).toMatchObject({ request: 'une maison au toit rouge', negative: 'dog' });
  });

  it('telle quelle : la consigne garde ses réglages et son négatif', () => {
    const asIs = { negative: 'text', steps: 12, cfg: 4, sampler: 'Euler a', scheduler: 'Karras' };
    expect(planImageRemake({ ...from, asIs }, 'plus sombre')).toMatchObject({ asIs, negative: 'text' });
  });
});

describe('quelle image ?', () => {
  const made = (path: string, request?: string): MadeImage => ({ path, project: 'perso', madeAt: 0, ...(request ? { request } : {}) });

  it.each([
    ['Montre-moi la dernière image', 'renard', { rank: 1 }],
    ['Montre-moi l’avant-dernière image', undefined, { rank: 2 }],
    ['Refais l’image du renard en bleu', undefined, { words: 'renard' }],
    ['Remontre-moi le dessin de la maison sur mon téléphone', undefined, { words: 'maison' }],
    ['Refais-la avec le toit jaune', 'le toit jaune', { rank: 1 }],
    ['Montre la troisième', '3', { rank: 3 }],
    ['Montre-moi ça', 'renard roux', { words: 'renard roux' }],
    ['Montre-moi ça', undefined, { rank: 1 }],
  ])('« %s » (%s)', (request, given, expected) => expect(whichImage(request, given)).toEqual(expected));

  it('cherche dans la demande, sinon dans le nom du fichier', () => {
    const fox = made('C:\\i\\141000-un-renard-1.png');
    const house = made('C:\\i\\141500-image-1.png', 'Une maison au toit rouge');
    expect(searchMadeImages([house, fox], 'renards')).toEqual([fox]);
    expect(searchMadeImages([house, fox], 'maison rouge')).toEqual([house]);
    expect(searchMadeImages([house, fox], 'bateau')).toEqual([]);
    expect(madeImageLabel(fox)).toBe('un renard');
    expect(madeImageLabel(house)).toBe('Une maison au toit rouge');
  });
});

describe('ce que dit la phrase', () => {
  it.each([
    'Montre-moi la dernière image',
    'montre moi la derniere imaje',
    'Affiche la dernière image sur mon téléphone',
    'Envoie la dernière image sur mon iPhone',
    'Quelles sont mes dernières images ?',
    'Liste les trois dernières images',
    'Remontre-moi l’image du renard',
    'Retrouve le dessin de la maison',
    'Quelles images tu as faites hier ?',
    'Montre l’image que tu as faite tout à l’heure',
  ])('voir : « %s »', (said) => expect(imageAgainRequest(said)).toBe('voir'));

  it.each([
    'Refais la dernière image avec un toit jaune',
    'refait la derniere image mais en plus sombre',
    'Modifie la dernière image : le toit en jaune',
    'Change la dernière image, enlève le chien',
    'Tu peux refaire l’image du renard en bleu ?',
  ])('refaire : « %s »', (said) => expect(imageAgainRequest(said)).toBe('refaire'));

  it.each([
    'Génère une image de renard',
    'Dessine-moi une maison',
    'Ouvre l’image vacances.png',
    'Montre-moi les photos du dossier Vacances',
    'Montre-moi la dernière photo',
    'Ouvre la dernière capture d’écran',
    'Cherche une image de renard sur Internet',
    'Monte l’image disque',
    'Comment modifier une image ?',
    'C’est quoi la dernière chanson de ce groupe ?',
    'Refais-la avec le toit jaune',
    'Refais la pièce en plus haut',
    'Montre-moi mes derniers mails',
  ])('ni l’un ni l’autre : « %s »', (said) => expect(imageAgainRequest(said)).toBeNull());

  it.each([
    ['Refais-la avec le toit jaune', 'refaire'],
    ['la même en bleu', 'refaire'],
    ['Recommence', 'refaire'],
    ['Refais-la mais sans le chien', 'refaire'],
    ['Montre-la sur mon téléphone', 'voir'],
    ['Corrige la faute dans mon texte', null],
    ['Recommence le minuteur', null],
    ['Mets la en pause', null],
    ['Merci, elle est super', null],
    ['Quelle heure est-il ?', null],
    ['Ouvre Chrome', null],
  ])('juste après une image : « %s » → %s', (said, expected) => expect(imageAgainFollowUp(said)).toBe(expected));

  it('l’équipe Images, juste après une image ; les autres règles passent avant « mets… en… »', () => {
    const available = new Set<OrchestraTeam>(['conversation', 'pc', 'fichiers', 'web', 'musique', 'quotidien', 'images', 'code']);
    const history = [createMessage('user', 'Génère une image de maison', { direct: 'image' }), createMessage('assistant', 'Image générée.', { direct: 'image' })];
    const team = (text: string, after = true) => expressTeam({ text, available, history: after ? history : [] });
    for (const said of ['Refais-la avec le toit jaune', 'Mets le toit en jaune', 'Enlève le chien', 'Modifie la couleur du ciel', 'Montre-la sur mon téléphone']) expect(team(said), said).toBe('images');
    expect(team('Mets le toit en jaune', false)).not.toBe('images');
    expect(team('Mets La vie en rose')).toBe('musique');
    expect(team('Mets du jazz en fond')).toBe('musique');
    expect(team('Mets le son plus fort')).not.toBe('images');
    expect(team('Ajoute du lait à la liste')).not.toBe('images');
    expect(team('Quel temps fait-il à Lyon ?')).toBe('web');
  });

  it('« juste après » : l’échange d’avant, pas plus loin', () => {
    const image = [createMessage('user', 'Une image de renard'), createMessage('tool', 'faite', { toolName: 'image_refaire', toolStatus: 'ok' }), createMessage('assistant', 'Voilà.')];
    expect(imageJustMade(image, 'Refais-la')).toBe(true);
    expect(imageJustMade([...image, createMessage('user', 'Refais-la')], 'Refais-la')).toBe(true);
    expect(imageJustMade([...image, createMessage('user', 'Merci'), createMessage('assistant', 'De rien.')], 'Refais-la')).toBe(false);
    expect(imageJustMade([createMessage('user', '/image x', { direct: 'image' }), createMessage('assistant', 'fait', { direct: 'image' })], 'Refais-la')).toBe(true);
    expect(imageJustMade([createMessage('user', 'Une image'), createMessage('tool', 'raté', { toolName: 'generer_image', toolStatus: 'error' }), createMessage('assistant', 'Raté.')], 'Refais-la')).toBe(false);
    expect(imageJustMade([], 'Refais-la')).toBe(false);
  });
});
