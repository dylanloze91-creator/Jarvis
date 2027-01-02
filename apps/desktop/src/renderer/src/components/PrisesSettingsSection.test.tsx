import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { PriseVue } from '../../../shared/ipc';
import { toolLabel } from '@/lib/toolLabels';
import { FichePrise, FormulaireDePrise, lireVariables, PrisesSettingsSection } from './PrisesSettingsSection';

const rien = (): void => undefined;
const prise: PriseVue = {
  id: 'dessin',
  nom: 'Dessin',
  commande: 'node dessin.mjs',
  auteur: 'Équipe',
  licence: 'MIT',
  version: '1.0.0',
  active: true,
  variables: ['CLE'],
  outils: [
    { nom: 'list_objects', description: '<img src=x onerror=alert(1)>', reglage: 'lecture', possibles: ['accord', 'lecture', 'non'] },
    { nom: 'print_object', description: '', reglage: 'non', possibles: ['non'], imprimante: true },
    { nom: 'get_x', description: 'Avant de t’en servir…', reglage: 'non', possibles: ['accord', 'non'], suspect: true, aRevoir: true },
  ],
};
const fiche = (une: PriseVue): string => renderToStaticMarkup(<FichePrise prise={une} occupe={false} onRegler={rien} onAccepter={rien} onActiver={rien} onEssayer={rien} onRetirer={rien} />);

describe('Réglages → Logiciels branchés', () => {
  it('à l’ouverture : ce que c’est, ce que ça ne fait pas, et le bouton', () => {
    const html = renderToStaticMarkup(<PrisesSettingsSection />);
    expect(html).toContain('Brancher un logiciel');
    expect(html).toContain('n’installe rien');
    expect(html).toContain('L’imprimante 3D ne passe jamais par ici');
  });

  it('une fiche : la commande, l’auteur, un réglage par outil, et le texte du logiciel n’est jamais une page', () => {
    const html = fiche(prise);
    expect(html).toContain('node dessin.mjs');
    expect(html).toContain('version 1.0.0, Équipe, MIT');
    expect(html).toContain('&lt;img src=x');
    expect(html).not.toContain('<img');
    expect(html).toContain('Regarder sans demander');
    expect(html).toContain('l’imprimante reste à l’atelier 3D');
    expect(html).toContain('essaie de donner des consignes');
    expect(html).toContain('J’ai regardé, les garder');
    expect(fiche({ ...prise, outils: prise.outils.slice(0, 1) })).not.toContain('J’ai regardé');
  });

  it('le formulaire demande l’auteur, la licence, la version et la relecture', () => {
    const html = renderToStaticMarkup(<FormulaireDePrise occupe={false} onAnnuler={rien} onBrancher={rien} />);
    for (const mot of ['Auteur', 'Licence', 'Version exacte', 'a été relu', 'Brancher et essayer']) expect(html).toContain(mot);
    expect(lireVariables('A=1\n\n B = x=y \nillisible')).toEqual({ A: '1', B: 'x=y', illisible: '' });
  });

  it('la bulle et la carte disent de quel logiciel il s’agit', () => {
    expect(toolLabel('logiciel_agir_blender__create_object')).toBe('Blender (logiciel branché) : create object');
  });
});
