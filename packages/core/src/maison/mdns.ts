/**
 * Trouver les lumières Elgato par mDNS (`_elg._tcp.local`) : la lecture des réponses. Pur.
 *
 * Aucune adresse n'est jamais écrite en dur : la lampe donne la sienne à chaque recherche. Seule une
 * adresse privée du réseau de la maison est gardée.
 */
import { isPrivateIpAddress } from '../web/urlSafety.js';

export const ELGATO_SERVICE = '_elg._tcp.local';

export interface LightRecord {
  name?: string;
  type?: string;
  data?: unknown;
}

export interface FoundLight {
  /** Le nom annoncé par la lampe, sans le type de service : « Elgato Light Strip AB12 ». */
  id: string;
  address: string;
  port: number;
}

/** Les lampes d'une réponse mDNS (réponses et compléments). `source` : d'où vient le paquet. */
export function readLightAnswers(records: readonly LightRecord[], source: string): FoundLight[] {
  const found: FoundLight[] = [];
  for (const record of records) {
    if (record.type !== 'PTR' || record.name?.toLowerCase() !== ELGATO_SERVICE || typeof record.data !== 'string') continue;
    const instance = record.data;
    const id = instance.replace(/\._elg\._tcp\.local\.?$/iu, '').trim();
    const service = records.find((other) => other.type === 'SRV' && other.name === instance)?.data as { port?: unknown; target?: unknown } | undefined;
    const port = service?.port;
    if (!id || id.length > 80 || typeof port !== 'number' || !Number.isInteger(port) || port < 1 || port > 65_535) continue;
    const own = records.find((other) => other.type === 'A' && other.name === service?.target)?.data;
    const address = typeof own === 'string' ? own : source;
    // Une adresse du réseau de la maison : ni Internet, ni ce PC lui-même.
    if (!/^\d{1,3}(?:\.\d{1,3}){3}$/u.test(address) || /^(?:0|127)\./u.test(address) || !isPrivateIpAddress(address)) continue;
    if (!found.some((light) => light.id === id)) found.push({ id, address, port });
  }
  return found;
}
