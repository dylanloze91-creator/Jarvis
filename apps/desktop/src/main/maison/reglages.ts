import { lightStateWords } from '@jarvis/core';
import type { HouseLight } from '../../shared/ipc.js';
import type { LightSeen } from './lumieres.js';

/** Les lampes telles que les réglages les montrent : leur nom et leur état en mots, jamais une adresse. */
export const listLights = (lights: readonly LightSeen[]): HouseLight[] =>
  lights.map(({ id, name, state }) => ({ id, ...(name ? { name } : {}), state: state ? lightStateWords(state) : null }));
