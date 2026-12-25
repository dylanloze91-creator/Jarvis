/**
 * Trouver les lumières Elgato sur le réseau de la maison, par une question mDNS (outils manquants, lot 4,
 * 25 décembre 2026). Une question part de chaque interface du réseau local, sur un port éphémère : le
 * port 5353 reste au système et à l'annonce des enceintes. Aucune adresse n'est écrite en dur.
 *
 * Appelé seulement quand on demande une lumière, ou quand on ouvre « Maison » dans les réglages : jamais
 * au démarrage.
 */
import { createSocket, type Socket } from 'node:dgram';
import { createRequire } from 'node:module';
import { ELGATO_SERVICE, readLightAnswers, type FoundLight, type LightRecord } from '@jarvis/core';
import { keptLanAddresses } from '../speaker/lan.js';

interface MdnsPacket {
  answers?: LightRecord[];
  additionals?: LightRecord[];
}

interface MdnsHandle {
  on(event: 'response', listener: (packet: MdnsPacket, from: { address: string }) => void): void;
  on(event: 'error' | 'warning', listener: (error: Error) => void): void;
  query(packet: { questions: Array<{ name: string; type: string }> }): void;
  destroy(): void;
}

const require = createRequire(import.meta.url);
const createMdns = require('multicast-dns') as (options: { socket: Socket; bind: false }) => MdnsHandle;

const SEARCH_MS = 2_500;
/** Une question perdue en Wi-Fi est courante : elle est reposée. */
const ASK_AGAIN_MS = 900;
/** Les lampes connues ont répondu : une nouvelle, branchée depuis, a encore ce temps-là. */
const GRACE_MS = 300;

function bound(address: string): Promise<Socket | null> {
  return new Promise((resolve) => {
    const socket = createSocket({ type: 'udp4', reuseAddr: false });
    socket.once('error', () => {
      socket.close();
      resolve(null);
    });
    socket.bind({ address, port: 0 }, () => {
      socket.removeAllListeners('error');
      try {
        socket.setMulticastInterface(address);
      } catch {
        // L'interface par défaut servira.
      }
      resolve(socket);
    });
  });
}

/**
 * Les lampes qui répondent. `expected` : celles déjà connues ; quand toutes ont répondu, la recherche
 * s'arrête presque tout de suite. Vide : la recherche va au bout.
 */
export async function findLights(expected: readonly string[] = [], addresses: () => Promise<string[]> = keptLanAddresses): Promise<FoundLight[]> {
  const found = new Map<string, FoundLight>();
  const handles: MdnsHandle[] = [];
  let done = (): void => undefined;
  const everyone = new Promise<void>((resolve) => {
    done = resolve;
  });
  for (const address of await addresses()) {
    const socket = await bound(address);
    if (!socket) continue;
    const mdns = createMdns({ socket, bind: false });
    handles.push(mdns);
    mdns.on('error', () => undefined);
    mdns.on('warning', () => undefined);
    mdns.on('response', (packet, from) => {
      for (const light of readLightAnswers([...(packet.answers ?? []), ...(packet.additionals ?? [])], from.address)) found.set(light.id, light);
      if (expected.length && expected.every((id) => found.has(id))) setTimeout(done, GRACE_MS);
    });
  }
  if (!handles.length) return [];
  const ask = (): void => {
    for (const mdns of handles) {
      try {
        mdns.query({ questions: [{ name: ELGATO_SERVICE, type: 'PTR' }] });
      } catch {
        // Interface partie entre-temps.
      }
    }
  };
  ask();
  const again = setInterval(ask, ASK_AGAIN_MS);
  const end = setTimeout(done, SEARCH_MS);
  await everyone;
  clearInterval(again);
  clearTimeout(end);
  for (const mdns of handles) {
    try {
      mdns.destroy();
    } catch {
      // Déjà fermée.
    }
  }
  return [...found.values()];
}
