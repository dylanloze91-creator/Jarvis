/**
 * Les cryptos que Jarvis reconnaît par leur nom, toujours en euros (`BTC-EUR`, Yahoo Finance).
 * « avalanche » ou « link » seuls sont des mots ordinaires : ils ne sont pas dans la liste.
 */
const CRYPTOS: ReadonlyArray<{ code: string; name: string; said: readonly string[] }> = [
  { code: 'BTC', name: 'Bitcoin', said: ['bitcoin', 'bitcoins', 'btc'] },
  { code: 'ETH', name: 'Ethereum', said: ['ethereum', 'ether', 'eth'] },
  { code: 'SOL', name: 'Solana', said: ['solana'] },
  { code: 'XRP', name: 'XRP', said: ['xrp', 'ripple'] },
  { code: 'ADA', name: 'Cardano', said: ['cardano'] },
  { code: 'DOGE', name: 'Dogecoin', said: ['dogecoin', 'doge coin'] },
  { code: 'LTC', name: 'Litecoin', said: ['litecoin'] },
  { code: 'DOT', name: 'Polkadot', said: ['polkadot'] },
  { code: 'BCH', name: 'Bitcoin Cash', said: ['bitcoin cash'] },
  { code: 'LINK', name: 'Chainlink', said: ['chainlink'] },
  { code: 'BNB', name: 'BNB', said: ['bnb', 'binance coin'] },
  { code: 'XMR', name: 'Monero', said: ['monero'] },
];

export interface Crypto {
  symbol: string;
  name: string;
}

export function knownCrypto(said: string): Crypto | null {
  const plain = said
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/^(?:(?:le|la|les|du|de|des|cours|prix) |un |l['’]|d['’])+/, '')
    .trim();
  const found = CRYPTOS.find((one) => one.said.includes(plain));
  return found ? { symbol: `${found.code}-EUR`, name: found.name } : null;
}
