/**
 * Parler à une lumière Elgato, en HTTP sur le réseau de la maison (outils manquants, lot 4). Trois appels
 * seulement : lire l'état, le changer, la faire clignoter. Une adresse d'Internet est refusée, une
 * redirection aussi.
 */
import { isPrivateIpAddress, lightOrderBody, readLightState, type FoundLight, type LightChange, type LightState } from '@jarvis/core';

const READ_MS = 3_000;
const WRITE_MS = 4_000;
const BODY_MAX = 20_000;

export type LightAddress = Pick<FoundLight, 'address' | 'port'>;

async function call({ address, port }: LightAddress, path: string, init: RequestInit, timeout: number): Promise<string> {
  if (!isPrivateIpAddress(address)) throw new Error('adresse hors du réseau de la maison');
  const response = await fetch(`http://${address}:${port}${path}`, { ...init, redirect: 'error', signal: AbortSignal.timeout(timeout) });
  const text = (await response.text()).slice(0, BODY_MAX);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return text;
}

export async function readLight(light: LightAddress): Promise<LightState> {
  const state = readLightState(JSON.parse(await call(light, '/elgato/lights', {}, READ_MS)));
  if (!state) throw new Error('réponse illisible');
  return state;
}

export async function changeLight(light: LightAddress, change: LightChange): Promise<void> {
  await call(light, '/elgato/lights', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(lightOrderBody(change)) }, WRITE_MS);
}

/** La lampe clignote quelques secondes : pour savoir laquelle c'est, au moment de lui donner un nom. */
export async function blinkLight(light: LightAddress): Promise<void> {
  await call(light, '/elgato/identify', { method: 'POST' }, WRITE_MS);
}
