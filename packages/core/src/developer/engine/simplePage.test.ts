import { describe, expect, it } from 'vitest';
import { fallbackFactory, steerFactory, templatePlan } from './fallbacks.js';
import { asksForSimplePage, simplePageProblem } from './simplePage.js';
import { renderTemplate, type FactoryOutput } from './templates.js';

const FRAIS =
  'Je veux un petit programme pour partager les frais d’un week-end. Une page à ouvrir dans mon navigateur, sans internet et sans rien installer.';

describe('page simple à ouvrir d’un double-clic', () => {
  it.each([
    FRAIS,
    'Fais-moi une page hors ligne pour calculer mes chutes de vinyle',
    'une petite page que j’ouvre d’un double-clic pour noter mes heures',
    'Crée une page web dans un seul fichier pour convertir des unités',
    // Renvoi du 30/12, puis des tournures voisines.
    'Je veux une page que je peux ouvrir avec mon navigateur',
    'Fais une petite page html pour noter mes commandes, rien à installer',
    'une page à ouvrir pour compter mes points',
    'Fais une page pour mes devis, pas besoin d’internet',
    'Une page qui marche sans réseau pour mes mesures',
    'Je voudrais une page, je veux l’ouvrir en double cliquant dessus',
    // Relecture du 31/12.
    'Fais-moi vite une page hors ligne pour mes points',
    'une page à ouvrir avec une vue par semaine de mes chantiers',
    'Une page sans connexion ni base de données',
    'une page html, pas de React ni rien',
    'une page sans serveur web',
    'une page hors connexion pour mes mesures',
    'une petite page en html pour mes notes',
    'un fichier html que j’ouvre pour compter mes heures',
    'fais une page pour mes devis, il faut pas qu’il y ait besoin de serveur',
  ])('« %s » part de la page simple, quoi que choisisse l’ARCHITECTE', (request) => {
    expect(asksForSimplePage(request)).toBe(true);
    for (const template of ['vite-react', 'node-cli'] as const) {
      const chosen: FactoryOutput = { template, name: 'Essai', description: '' };
      expect(steerFactory(request, chosen)).toEqual({ ...chosen, template: 'page-simple' });
    }
    expect(fallbackFactory(request).template).toBe('page-simple');
  });

  it.each([
    'Crée un site pour mes recettes',
    'Une page web React à ouvrir dans le navigateur',
    'Un outil hors ligne qui renomme des photos',
    'Ajoute une page de réglages au site',
    'Un site avec une page d’accueil qui s’ouvre sur mes photos',
    'Une page web TypeScript sans serveur',
    'Mets en page mes notes',
    // Relecture du 31/12 : la page n'est pas la chose demandée.
    'un script qui convertit des pages html en pdf',
    'Un outil en ligne de commande qui télécharge des pages html',
    'Une api qui renvoie des pages html',
    'Un serveur qui sert une page html',
    'un bot qui surveille une page html et m’envoie un mail',
    'une appli qui scrape des pages html',
    'un site next.js avec des pages html',
    'Un outil en ligne de commande, rien à installer, qui compte les pages d’un livre',
    'Un tableau de bord avec une page de connexion, pas de connexion automatique',
    'Une application angular avec une page à ouvrir',
    'Une application web pour gérer mon stock, je veux l’ouvrir dans mon navigateur, avec une page par client',
    'un programme qui découpe un pdf en pages, hors ligne',
    'Une appli web pour suivre mes lectures, nombre de pages par jour, hors ligne',
    'une extension chrome qui s’ouvre sur chaque page',
  ])('« %s » garde le choix d’avant', (request) => {
    expect(asksForSimplePage(request)).toBe(false);
  });

  it('un jeu ou un .exe garde son gabarit', () => {
    const react: FactoryOutput = { template: 'vite-react', name: 'Essai', description: '' };
    expect(steerFactory('Un jeu Pong, une page à ouvrir sans internet', react).template).toBe('web-game');
    expect(steerFactory('Une appli Windows .exe, avec une page à ouvrir', react).template).toBe(
      'dotnet-winforms',
    );
  });

  it('le gabarit s’ouvre du disque, et le plan de secours vise ses fichiers', () => {
    const files = renderTemplate('page-simple', { packageName: 'frais', title: 'Frais', description: '' });
    const paths = new Set(files.map((f) => f.path));
    const html = files.find((f) => f.path === 'index.html')!.content;
    expect(simplePageProblem(html, (p) => paths.has(p))).toBeNull();
    for (const file of templatePlan('page-simple', FRAIS)!.files) expect(paths).toContain(file.path);
  });

  it('dit pourquoi une page s’ouvrirait blanche', () => {
    const tout = () => true;
    expect(simplePageProblem('<script type="module" src="a.js"></script>', tout)).toMatch(/blanche/);
    expect(simplePageProblem('<script src="/src/a.js"></script>', tout)).toMatch(/relatif/);
    expect(simplePageProblem('<script src="https://cdn.test/a.js"></script>', tout)).toMatch(/Internet/);
    expect(simplePageProblem('<script src="a.js"></script>', () => false)).toMatch(/n’existe pas/);
    expect(simplePageProblem('<meta http-equiv="refresh" content="5; url=https://x.test/a">', tout)).toMatch(/part toute seule/);
    expect(simplePageProblem('<meta http-equiv="refresh" content="60"><meta name="description" content="url=https://x.test">', tout)).toBeNull();
    expect(simplePageProblem('<!-- <script type="module"> --><p>ok</p><a href="https://x.test">x</a>', tout)).toBeNull();
  });

  it('un nom avec « % » et une balise écrite dans un script ne trompent pas le contrôle', () => {
    const seen: string[] = [];
    expect(simplePageProblem('<img src="50%.png">', (p) => (seen.push(p), true))).toBeNull();
    expect(seen).toEqual(['50%.png']);
    expect(simplePageProblem('<img src="50%.png">', () => false)).toMatch(/n’existe pas/);
    expect(simplePageProblem(`<script>liste.innerHTML = '<img src="' + nom + '">';</script>`, () => false)).toBeNull();
    expect(simplePageProblem('<img src="mon image.png"><img src=\'a%23b.png\'>', (p) => ['mon image.png', 'a#b.png'].includes(p))).toBeNull();
    expect(simplePageProblem('<template><img src="${x}"></template><!-- <img src="absent.png"> -->', () => false)).toBeNull();
    expect(simplePageProblem('<script>const a = "<!--";</script><script type="module" src="a.js"></script>', () => true)).toMatch(/blanche/);
    expect(simplePageProblem('<script type="module">import "./a.js"</script>', () => true)).toMatch(/blanche/);
  });
});
