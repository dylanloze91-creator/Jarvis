import { describe, expect, it } from 'vitest';
import { windowSpeechText } from '../speaker/speaker.js';
import { chooseValue, companyKey, dayAlert, findValue, pickReason, quoteLine, readBourse, readHistory, reportHeadline, weekMove, weekReport, type Followed, type PriceHistory, type ReportRow } from './index.js';

const NOW = new Date(2026, 11, 27, 19, 0);
const action: Followed = { symbol: 'EXA.PA', name: 'Exemplia', kind: 'action' };
const crypto: Followed = { symbol: 'BTC-EUR', name: 'Bitcoin', kind: 'crypto' };
const history = (over: Partial<PriceHistory> = {}): PriceHistory => ({
  symbol: 'EXA.PA',
  price: 110,
  currency: 'EUR',
  asOf: new Date(2026, 11, 25, 17, 35).toISOString(),
  day: '2026-12-25',
  dayPercent: 1,
  closes: [
    { day: '2026-12-17', close: 95 },
    { day: '2026-12-18', close: 100 },
    { day: '2026-12-21', close: 104 },
    { day: '2026-12-25', close: 110 },
  ],
  ...over,
});

describe('phrases de la bourse', () => {
  it.each([
    ['Suis Airbus', { kind: 'suivre', name: 'Airbus', sure: false }],
    ['Jarvis, suis le bitcoin.', { kind: 'suivre', name: 'Bitcoin', sure: true }],
    ['Tu peux suivre l’action Orange s’il te plaît ?', { kind: 'suivre', name: 'Orange', sure: true }],
    ['surveille le cours de L’Oréal', { kind: 'suivre', name: "L'Oréal", sure: true }],
    ['ajoute Airbus à mes valeurs', { kind: 'suivre', name: 'Airbus', sure: true }],
    ['Suis L’Oréal', { kind: 'suivre', name: "L'Oréal", sure: false }],
    ['suis le CAC 40', { kind: 'suivre', name: 'CAC 40', sure: true }],
    ['Ne suis plus Airbus', { kind: 'oublier', name: 'Airbus', sure: false }],
    ['arrête de suivre l’ethereum', { kind: 'oublier', name: 'Ethereum', sure: true }],
    ['enlève Airbus de mes actions', { kind: 'oublier', name: 'Airbus', sure: true }],
    ['Suis aussi Total', { kind: 'suivre', name: 'Total', sure: false }],
    ['je ne veux plus suivre Airbus', { kind: 'oublier', name: 'Airbus', sure: false }],
    ['ajoute le bitcoin à ma liste', { kind: 'suivre', name: 'Bitcoin', sure: true }],
    ['retire le bitcoin de ma liste', { kind: 'oublier', name: 'Bitcoin', sure: true }],
    ['qu est ce que je suis en bourse', { kind: 'liste' }],
    ['Qu’est ce que je suis ?', { kind: 'liste' }],
    ['point crypto', { kind: 'point' }],
    ['quoi de neuf en bourse ?', { kind: 'point' }],
    ['combien vaut un bitcoin', { kind: 'cours', crypto: { symbol: 'BTC-EUR', name: 'Bitcoin' } }],
    ['c’est à combien le bitcoin ?', { kind: 'cours', crypto: { symbol: 'BTC-EUR', name: 'Bitcoin' } }],
    ['où en est le bitcoin ?', { kind: 'cours', crypto: { symbol: 'BTC-EUR', name: 'Bitcoin' } }],
    ['comment va l’ethereum', { kind: 'cours', crypto: { symbol: 'ETH-EUR', name: 'Ethereum' } }],
    ['Qu’est-ce que je suis ?', { kind: 'liste' }],
    ['Quelles actions je suis ?', { kind: 'liste' }],
    ['Fais-moi le point bourse', { kind: 'point' }],
    ['tu peux me faire le point sur mes actions ?', { kind: 'point' }],
    ['Comment vont mes cryptos ?', { kind: 'point' }],
    ['Combien vaut le bitcoin ?', { kind: 'cours', crypto: { symbol: 'BTC-EUR', name: 'Bitcoin' } }],
    ['cours de l’ethereum aujourd’hui', { kind: 'cours', crypto: { symbol: 'ETH-EUR', name: 'Ethereum' } }],
  ])('%s', (said, order) => expect(readBourse(said)).toEqual(order));

  it.each([
    'Je suis fatigué', 'suis-moi', 'Suis la recette', 'suis mon colis', 'suis ce lien', 'Qu’est-ce que je suis bête', 'fais le point', 'fais-moi le point de la journée',
    'surveille le cours de l’opération', 'ajoute Orange à ma liste', 'suis-je à la maison ?', 'surveille Spotify', 'comment va Camille', 'où en est mon impression',
    'arrête', 'arrête de parler', 'ajoute du lait à ma liste', 'combien vaut ma maison', 'cours de guitare', 'surveille le four', 'surveille la cuisson et dis-moi quand c’est prêt', '',
  ])('« %s » n’est pas pour la bourse', (said) => expect(readBourse(said)).toBeNull());
});

describe('trouver la bonne valeur', () => {
  it('la même société sur plusieurs places : Paris ; une homonyme plus longue ne gêne pas', () => {
    expect(
      chooseValue('orange', [
        { symbol: 'OJ=F', shortname: 'Orange Juice', quoteType: 'FUTURE' },
        { symbol: 'OBT', longname: 'Orange County Bancorp, Inc.', quoteType: 'EQUITY' },
        { symbol: 'ORANY', longname: 'Orange S.A.', quoteType: 'EQUITY' },
        { symbol: 'ORA.PA', longname: 'Orange S.A.', shortname: 'ORANGE', quoteType: 'EQUITY' },
      ]),
    ).toEqual({ kind: 'trouve', exact: true, value: { symbol: 'ORA.PA', name: 'Orange', kind: 'action' } });
  });

  it('les noms courants, sans réseau ; Dassault en désigne deux', async () => {
    const fetchImpl = (async () => Promise.reject(new Error('aucun réseau ici'))) as unknown as typeof fetch;
    for (const [said, symbol] of [['Total', 'TTE.PA'], ['google', 'GOOGL'], ['Disney', 'DIS'], ['saint gobain', 'SGO.PA'], ['Air France', 'AF.PA'], ['CAC 40', '^FCHI'], ['L’Oréal', 'OR.PA']] as const) {
      expect(await findValue(said, { fetchImpl }), said).toMatchObject({ kind: 'trouve', exact: true, value: { symbol } });
    }
    expect(await findValue('Dassault', { fetchImpl })).toMatchObject({ kind: 'choix', values: [{ symbol: 'DSY.PA' }, { symbol: 'AM.PA' }] });
    expect([companyKey('Amazon.com, Inc.'), companyKey('The Coca-Cola Company'), companyKey("L'Air Liquide S.A.")]).toEqual(['amazon', 'coca cola', 'air liquide']);
  });

  it('deux sociétés différentes : le choix ; aucune : rien', () => {
    const two = [
      { symbol: 'AB', longname: 'Exemplia Nord Inc.', quoteType: 'EQUITY' },
      { symbol: 'AC', longname: 'Exemplia Sud SA', quoteType: 'EQUITY' },
    ];
    expect(chooseValue('exemplia', two)).toMatchObject({ kind: 'choix', values: [{ symbol: 'AB' }, { symbol: 'AC' }] });
    expect(chooseValue('autre', two)).toEqual({ kind: 'rien' });
    expect([companyKey('Airbus SE'), companyKey('Apple Inc.'), companyKey('Orange S.A.')]).toEqual(['airbus', 'apple', 'orange']);
  });
});

describe('les chiffres', () => {
  it('la source lue telle quelle, jours sans cours sautés, crypto comptée depuis la clôture de la veille', async () => {
    const at = Date.UTC(2026, 11, 28, 12) / 1000;
    const day = 86_400;
    const reply = { chart: { result: [{ meta: { regularMarketPrice: 90, regularMarketTime: at, currency: 'EUR', gmtoffset: 0, regularMarketChangePercent: -30 }, timestamp: [at - 2 * day, at - day, at], indicators: { quote: [{ close: [80, null, 90] }] } }] } };
    const fetchImpl = (async () => Response.json(reply)) as unknown as typeof fetch;
    const read = await readHistory(crypto, { fetchImpl });
    expect(read).toMatchObject({ price: 90, day: '2026-12-28', dayPercent: 12.5, closes: [{ day: '2026-12-26', close: 80 }, { day: '2026-12-28', close: 90 }] });
    expect((await readHistory(action, { fetchImpl })).dayPercent).toBe(-30);
    await expect(readHistory(action, { fetchImpl: (async () => Response.json({ chart: { result: null } })) as unknown as typeof fetch })).rejects.toThrow();
  });

  it('la semaine part de la clôture d’il y a sept jours ; trop vieille ou absente : pas de chiffre', () => {
    expect(weekMove(history())).toEqual({ percent: 10, since: '2026-12-18' });
    expect(weekMove(history({ closes: [{ day: '2026-12-01', close: 90 }] }))).toBeNull();
    expect(weekMove(history({ closes: [] }))).toBeNull();
  });

  it('l’alerte : au seuil, sur un cours du jour, avec la même clé toute la journée', () => {
    const limits = { action: 5, crypto: 10 };
    const now = Date.parse(history().asOf) + 60_000;
    expect(dayAlert(action, history({ dayPercent: -5 }), limits, now)).toEqual({ id: 'bourse:EXA.PA:2026-12-25', percent: -5 });
    expect(dayAlert(action, history({ dayPercent: 4.9 }), limits, now)).toBeNull();
    expect(dayAlert(crypto, history({ dayPercent: 8 }), limits, now)).toBeNull();
    expect(dayAlert(action, history({ dayPercent: 9 }), limits, now + 86_400_000)).toBeNull();
    expect(dayAlert(action, history({ dayPercent: null }), limits, now)).toBeNull();
  });
});

describe('le point de la semaine', () => {
  const article = { title: 'Exemplia bondit après ses résultats', url: 'https://exemple.fr/a', source: 'Journal Exemple', publishedAt: new Date(2026, 11, 24).toISOString() };

  it('une raison : de la semaine, qui nomme la valeur et dit le même mouvement', () => {
    const now = NOW.getTime();
    expect(pickReason('Exemplia', 10, [article], now)).toBe(article);
    expect(pickReason('Exemplia', -10, [article], now)).toBeNull();
    expect(pickReason('Exemplia', 10, [{ ...article, title: 'Exemplia bondit puis chute' }], now)).toBeNull();
    expect(pickReason('Exemplia', 10, [{ ...article, title: 'Une rivale bondit' }], now)).toBeNull();
    expect(pickReason('Exemplia', 10, [{ ...article, publishedAt: new Date(2026, 10, 1).toISOString() }], now)).toBeNull();
    expect(pickReason('Exemplia', 10, [{ ...article, publishedAt: undefined }], now)).toBeNull();
    expect(pickReason('Exemplia', 10, [{ ...article, url: 'javascript:alert(1)' }], now)).toBeNull();
  });

  it.each([
    ['Air Liquide', 'Air France : le titre chute de 6 %'],
    ['Crédit Agricole', 'Crédit immobilier : la demande recule'],
    ['Société Générale', 'Assemblée générale : Renault en baisse'],
    ['Bitcoin', 'Bitcoin Cash chute de 10 %'],
    ['Orange', 'Vigilance orange : les températures en baisse'],
    ['Orange', 'Orange mécanique : la cote en baisse'],
    ['Vinci', 'Léonard de Vinci : fréquentation en baisse au Louvre'],
    ['Visa', 'Visa étudiant : les demandes en baisse'],
    ['Dassault Aviation', 'Dassault chute en bourse'],
    // Trouvé par le testeur : le mouvement est celui d'une autre.
    ['LVMH', 'L’action Hermès perd 1 % derrière LVMH et Kering, Dior en retrait'],
    ['LVMH', 'Hermès dépasse LVMH et perd 1 %'],
    ['LVMH', 'LVMH devancé par Hermès, qui recule'],
    ['LVMH', 'LVMH : Hermès recule encore'],
    ['Airbus', 'Le CAC 40 recule, Airbus résiste'],
    ['Airbus', 'Baisse de Boeing, une chance pour Airbus'],
    ['LVMH', 'LVMH ne recule pas malgré la tempête'],
    ['Nvidia', 'La chute de Nvidia n’aura pas lieu'],
    ['Airbus', 'Airbus évite la chute'],
    ['Airbus', 'Airbus résiste à la baisse'],
    ['Airbus', 'Airbus limite son repli'],
    ['Airbus', 'Airbus perd un contrat face à Boeing'],
    ['Airbus', 'Airbus recule son calendrier pour un avion'],
    ['Airbus', 'Airbus : les livraisons en baisse en novembre'],
    ['Renault', 'Renault baisse ses prix'],
    ['TotalEnergies', 'TotalEnergies annonce une baisse des prix à la pompe'],
    ['Bitcoin', 'Bitcoin : les frais de transaction en baisse'],
    ['Airbus', 'Airbus perd 3 % de ses clients'],
    ['Airbus', 'Airbus : l’euro recule face au dollar'],
    ['Airbus', 'Airbus : son rival américain chute en bourse'],
    ['Airbus', 'Airbus pourrait chuter en bourse, selon un analyste'],
    ['Airbus', 'L’action Airbus va-t-elle reculer ?'],
    ['Bitcoin', 'Le bitcoin peut-il encore chuter ?'],
    ['Airbus', 'Airbus : après la chute de la semaine dernière, le titre se reprend'],
    ['Airbus', 'L’action Airbus recule de 20 % en un an'],
  ])('%s : « %s » parle d’autre chose', (name, title) => expect(pickReason(name, -5, [{ ...article, title }], NOW.getTime())).toBeNull());

  it.each([
    ['Alphabet', 'Google chute à Wall Street'],
    ['Schneider Electric', 'Schneider recule après ses résultats'],
    ['Air France-KLM', 'Air France chute en bourse'],
    ["L'Oréal", 'Luxe : l’Oréal en baisse'],
    ['Vinci', 'Vinci : le titre recule'],
    ['LVMH', 'L’action LVMH recule face à Hermès'],
    ['Airbus', 'Pourquoi Airbus chute en bourse'],
    ['Airbus', 'Baisse de l’action Airbus après un retard'],
    ['Airbus', 'Airbus s’effondre à Paris'],
    ['Bitcoin', 'Le bitcoin chute sous un seuil'],
    ['Airbus', 'Airbus (AIR) : le titre en net repli'],
    ['Airbus', 'Airbus perd 3,2 % à Paris'],
    ['Airbus', 'Airbus en baisse de 3 % après un retard'],
    ['Nvidia', 'La chute de Nvidia en bourse inquiète'],
    ['Airbus', 'Le CAC 40 hésite, Airbus recule de 3 %'],
  ])('%s : « %s » parle bien d’elle', (name, title) => expect(pickReason(name, -5, [{ ...article, title }], NOW.getTime())).not.toBeNull());

  it('« suis le cours de maths » n’est pas sûr : rien ne part chez la source', () => {
    expect(readBourse('suis le cours de maths')).toMatchObject({ sure: false });
  });

  it('la voix lit le nom du journal, jamais l’adresse', () => {
    const said = windowSpeechText('Dans la presse : « A » ([Journal Exemple](https://exemple.fr/a)).');
    expect(said).toBe('Dans la presse : « A » (Journal Exemple).');
  });

  it('la plus forte variation d’abord, la raison avec son lien, sinon dit', () => {
    const rows: ReportRow[] = [
      { value: crypto, history: history({ symbol: 'BTC-EUR', price: 98, asOf: new Date(2026, 11, 27, 18, 50).toISOString(), day: '2026-12-27', closes: [{ day: '2026-12-20', close: 100 }] }), reason: null },
      { value: { symbol: 'X', name: 'Perdue', kind: 'action' }, history: null, reason: null },
      { value: action, history: history(), reason: article },
    ];
    expect(weekReport(rows, NOW).split('\n')).toEqual([
      'Le point de la semaine :',
      '- Exemplia : en hausse de 10,0 % (110,00 €, cours du 25 décembre à 17 h 35). Dans la presse : « Exemplia bondit après ses résultats » ([Journal Exemple](https://exemple.fr/a)).',
      '- Bitcoin : en baisse de 2,0 % (98,00 €, cours d’aujourd\'hui à 18 h 50). Je n’ai pas trouvé pourquoi.',
      '- Perdue : je n’ai pas pu lire son cours.',
    ]);
    expect(reportHeadline(rows)).toContain('Exemplia, en hausse de 10,0 %');
    expect(reportHeadline([rows[1]!])).toBeNull();
  });

  it('dix lignes au plus, un cours ancien dit comme tel, un indice en points', () => {
    const many = Array.from({ length: 14 }, (_, index) => ({ value: { ...action, name: `Valeur ${index}` }, history: history(), reason: null }));
    const lines = weekReport(many, NOW).split('\n');
    expect(lines).toHaveLength(10);
    expect(lines.at(-1)).toBe('- Et 6 autres valeurs, qui ont moins bougé.');
    expect(weekReport([{ value: action, history: history(), reason: null }], new Date(2027, 0, 10))).toContain('dernier cours connu, du 25 décembre 2026');
    expect(quoteLine({ ...action, name: 'CAC 40', points: true }, history(), NOW)).toContain('110,00 points');
    for (const line of [...lines, quoteLine(action, history(), NOW)]) expect(line).not.toMatch(/ach[eè]te|vends|devrait|va (?:monter|baisser)/i);
  });
});
