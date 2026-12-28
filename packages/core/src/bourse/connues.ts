/**
 * Les sociétés et les indices dont on parle le plus, sous le nom qu'on leur donne : « Total », « Google »,
 * « Coca ». Trouvés sans réseau ; symboles relus chez Yahoo Finance le 28 décembre 2026.
 * Un nom porté par deux sociétés (« Dassault ») les rend toutes les deux.
 */
import type { Followed } from './calcul.js';

const KNOWN: ReadonlyArray<readonly [symbol: string, name: string, also?: readonly string[]]> = [
  ['AIR.PA', 'Airbus'],
  ['AC.PA', 'Accor'],
  ['AI.PA', 'Air Liquide', ["l'air liquide"]],
  ['MT.AS', 'ArcelorMittal', ['arcelor mittal', 'arcelor']],
  ['CS.PA', 'AXA'],
  ['BNP.PA', 'BNP Paribas', ['bnp']],
  ['EN.PA', 'Bouygues'],
  ['BVI.PA', 'Bureau Veritas'],
  ['CAP.PA', 'Capgemini', ['cap gemini']],
  ['CA.PA', 'Carrefour'],
  ['ACA.PA', 'Crédit Agricole'],
  ['BN.PA', 'Danone'],
  ['DSY.PA', 'Dassault Systèmes', ['dassault']],
  ['AM.PA', 'Dassault Aviation', ['dassault']],
  ['EDEN.PA', 'Edenred'],
  ['FGR.PA', 'Eiffage'],
  ['ENGI.PA', 'Engie'],
  ['EL.PA', 'EssilorLuxottica', ['essilor', 'essilor luxottica']],
  ['ERF.PA', 'Eurofins', ['eurofins scientific']],
  ['ENX.PA', 'Euronext'],
  ['RMS.PA', 'Hermès', ['hermes international']],
  ['KER.PA', 'Kering'],
  ['OR.PA', "L'Oréal", ['loreal', 'oreal']],
  ['LR.PA', 'Legrand'],
  ['MC.PA', 'LVMH'],
  ['ML.PA', 'Michelin'],
  ['ORA.PA', 'Orange'],
  ['RI.PA', 'Pernod Ricard'],
  ['PUB.PA', 'Publicis'],
  ['RNO.PA', 'Renault'],
  ['SAF.PA', 'Safran'],
  ['SGO.PA', 'Saint-Gobain'],
  ['SAN.PA', 'Sanofi'],
  ['SU.PA', 'Schneider Electric', ['schneider']],
  ['GLE.PA', 'Société Générale'],
  ['STLAP.PA', 'Stellantis'],
  ['STMPA.PA', 'STMicroelectronics', ['st microelectronics', 'stmicro']],
  ['TEP.PA', 'Teleperformance'],
  ['HO.PA', 'Thales'],
  ['TTE.PA', 'TotalEnergies', ['total', 'total energies']],
  ['URW.PA', 'Unibail-Rodamco-Westfield', ['unibail', 'unibail rodamco']],
  ['VIE.PA', 'Veolia'],
  ['DG.PA', 'Vinci'],
  ['AF.PA', 'Air France-KLM', ['air france']],
  ['ALO.PA', 'Alstom'],
  ['UBI.PA', 'Ubisoft'],
  ['FDJU.PA', 'FDJ United', ['fdj', 'la francaise des jeux', 'francaise des jeux']],
  ['ATO.PA', 'Atos'],
  ['SPIE.PA', 'SPIE'],
  ['AAPL', 'Apple'],
  ['MSFT', 'Microsoft'],
  ['NVDA', 'Nvidia'],
  ['GOOGL', 'Alphabet', ['google']],
  ['AMZN', 'Amazon'],
  ['META', 'Meta', ['facebook']],
  ['TSLA', 'Tesla'],
  ['NFLX', 'Netflix'],
  ['DIS', 'Disney', ['walt disney']],
  ['KO', 'Coca-Cola', ['coca']],
  ['PEP', 'PepsiCo', ['pepsi']],
  ['MCD', "McDonald's", ['mcdonalds', 'mcdonald', 'mcdo']],
  ['NKE', 'Nike'],
  ['INTC', 'Intel'],
  ['AMD', 'AMD'],
  ['IBM', 'IBM'],
  ['ORCL', 'Oracle'],
  ['ADBE', 'Adobe'],
  ['CRM', 'Salesforce'],
  ['PYPL', 'PayPal'],
  ['UBER', 'Uber'],
  ['ABNB', 'Airbnb'],
  ['SPOT', 'Spotify'],
  ['SBUX', 'Starbucks'],
  ['BA', 'Boeing'],
  ['V', 'Visa'],
  ['MA', 'Mastercard'],
  ['JPM', 'JPMorgan', ['jp morgan']],
  ['PFE', 'Pfizer'],
  ['AVGO', 'Broadcom'],
  ['QCOM', 'Qualcomm'],
  ['PLTR', 'Palantir'],
  ['COIN', 'Coinbase'],
  ['TM', 'Toyota'],
  ['005930.KS', 'Samsung', ['samsung electronics']],
  ['6758.T', 'Sony'],
  ['NTDOY', 'Nintendo'],
  ['SAP.DE', 'SAP'],
  ['VOW3.DE', 'Volkswagen'],
  ['BMW.DE', 'BMW'],
  ['MBG.DE', 'Mercedes-Benz', ['mercedes']],
  ['SIE.DE', 'Siemens'],
  ['ADS.DE', 'Adidas'],
  ['NESN.SW', 'Nestlé'],
  ['RACE.MI', 'Ferrari'],
  ['ASML.AS', 'ASML'],
  ['^FCHI', 'CAC 40', ['cac', 'cac40']],
  ['^GSPC', 'S&P 500', ['s&p', 's&p500', 'sp 500']],
  ['^IXIC', 'Nasdaq'],
  ['^NDX', 'Nasdaq-100'],
  ['^DJI', 'Dow Jones'],
  ['^GDAXI', 'DAX'],
  ['^STOXX50E', 'Euro Stoxx 50', ['eurostoxx 50', 'eurostoxx']],
];

/** « Saint-Gobain », « saint gobain » et « SAINT GOBAIN » : le même nom. */
export function valueKey(name: string): string {
  return name
    .replace(/[’`´]/g, "'")
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[-.]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Les noms d'une même société dans la presse (« Google » pour Alphabet), sauf ceux que deux sociétés partagent. */
export function pressNames(name: string): string[] {
  const also = KNOWN.find((one) => one[1] === name)?.[2] ?? [];
  return [name, ...also.filter((other) => KNOWN.filter((one) => one[2]?.includes(other)).length === 1)];
}

export function knownValues(said: string): Followed[] {
  const key = valueKey(said);
  return KNOWN.filter(([symbol, name, also]) => valueKey(name) === key || also?.includes(key) || (symbol.length > 2 && symbol.toLowerCase() === said.trim().toLowerCase())).map(([symbol, name]) => ({
    symbol,
    name,
    kind: 'action' as const,
    ...(symbol.startsWith('^') ? { points: true } : {}),
  }));
}
