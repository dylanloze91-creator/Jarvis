import { similarWord } from '@jarvis/core';
import { demandeArret } from '@/nuee/phraseEnAppel';

/**
 * Pendant un appel sur des haut-parleurs, le micro peut reprendre la fin de ce que Jarvis disait. Son texte et ce que
 * Whisper en écrit n'ont pas les mêmes signes (« 12 × 14 = 168. » et « douze fois 14 égale 168 », « 02 h 48 » et « 2h48 ») :
 * les deux se comparent donc comme ils se prononcent, en mots, et dans l'ordre.
 */
const PETITS = 'zero un deux trois quatre cinq six sept huit neuf dix onze douze treize quatorze quinze seize'.split(' ');
const DIZAINES: Record<number, string> = { 20: 'vingt', 30: 'trente', 40: 'quarante', 50: 'cinquante', 60: 'soixante', 80: 'quatre vingt' };

/** 168 → « cent soixante huit ». */
export function nombreDit(n: number): string {
  if (!Number.isSafeInteger(n) || n < 0) return String(n);
  for (const [un, nom] of [[1_000_000_000, 'milliard'], [1_000_000, 'million'], [1_000, 'mille'], [100, 'cent']] as const) {
    if (n < un) continue;
    const combien = Math.floor(n / un);
    const tete = combien === 1 && un <= 1_000 ? nom : `${nombreDit(combien)} ${nom}`;
    return n % un ? `${tete} ${nombreDit(n % un)}` : tete;
  }
  if (n <= 16) return PETITS[n]!;
  if (n < 20) return `dix ${PETITS[n - 10]}`;
  // 70 et 90 se comptent sur 60 et 80.
  const dizaine = n >= 60 ? (n >= 80 ? 80 : 60) : Math.floor(n / 10) * 10;
  const reste = n - dizaine;
  if (!reste) return DIZAINES[dizaine]!;
  return `${DIZAINES[dizaine]} ${reste % 10 === 1 && dizaine < 80 ? 'et ' : ''}${nombreDit(reste)}`;
}

const UNITES: Record<string, string> = { mm: 'millimetres', cm: 'centimetres', m: 'metres', km: 'kilometres', g: 'grammes', kg: 'kilos', min: 'minutes', s: 'secondes', l: 'litres', go: 'giga', mo: 'mega' };
const PAREILS: Record<string, string> = { une: 'un', egal: 'egale', egales: 'egale', egaux: 'egale', vingts: 'vingt', cents: 'cent', heure: 'heures', premiere: 'premier' };

/** Les mots d'un texte, tels qu'une voix les dit. */
export function motsDits(texte: string): string[] {
  return (
    texte
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/œ/g, 'oe')
      .replace(/(\d)[ \u00a0\u202f](?=\d{3}(?!\d))/g, '$1')
      .replace(/multipliee?s? par/g, ' fois ')
      .replace(/(?:\best )?\begale?s? a\b/g, ' egale ')
      .replace(/\b1er\b/g, ' premier ')
      .replace(/(\d)\s*[x*]\s*(?=\d)/g, '$1 fois ')
      .replace(/(\d)\s*(?:-|–)\s+(?=\d)|(\d)\s*−\s*(?=\d)/g, '$1$2 moins ')
      .replace(/(\d)\s*\/\s*(?=\d)/g, '$1 sur ')
      .replace(/(\d{1,2})\s*(?:h|:)\s*(\d{2})(?!\d)/g, '$1 heures $2 ')
      .replace(/(\d)\s*h(?![a-z])/g, '$1 heures ')
      .replace(/(\d)\s*(mm|cm|km|kg|min|go|mo|m|g|s|l)(?![a-z'’])/g, (_, chiffre: string, unite: string) => `${chiffre} ${UNITES[unite]} `)
      .replace(/×/g, ' fois ')
      .replace(/÷/g, ' divise par ')
      .replace(/−/g, ' moins ')
      .replace(/=/g, ' egale ')
      .replace(/\+/g, ' plus ')
      .replace(/%/g, ' pour cent ')
      .replace(/€/g, ' euros ')
      .replace(/°\s*c?(?![a-z])/g, ' degres ')
      .replace(/(\d)[.,](?=\d)/g, '$1 virgule ')
      .replace(/\d+/g, (chiffres) => ` ${nombreDit(Number(chiffres))} `)
      .match(/[a-z]+/g) ?? []
  ).map((mot) => PAREILS[mot] ?? mot);
}

/** Combien de mots de `eux` se retrouvent, dans l'ordre, dans ce qu'il disait. */
function communs(eux: readonly string[], siens: readonly string[]): number {
  let ligne = new Array<number>(siens.length + 1).fill(0);
  for (const mot of eux) {
    const suite = [0];
    for (let i = 0; i < siens.length; i += 1) suite.push(similarWord(mot, siens[i]!) ? ligne[i]! + 1 : Math.max(ligne[i + 1]!, suite[i]!));
    ligne = suite;
  }
  return ligne.at(-1)!;
}

/** Mot pour mot, d'affilée. */
const seSuivent = (eux: readonly string[], siens: readonly string[]): boolean => siens.some((_, debut) => eux.every((mot, i) => debut + i < siens.length && similarWord(mot, siens[debut + i]!)));
const aPeuPres = (eux: readonly string[], siens: readonly string[]): boolean => (eux.length < 3 ? seSuivent(eux, siens) : communs(eux, siens) / eux.length >= 0.75);

const NOMBRES = new Set([...PETITS, ...Object.values(DIZAINES).join(' ').split(' '), 'cent', 'mille'].filter((mot) => mot !== 'un'));
/** Il demande de choisir : « 9 h 30 » ou « du jazz » répond en reprenant ses mots. */
const DEMANDE = /\?|\b(?:dis[- ]moi|choisis|lequel|laquelle|lesquels|lesquelles)\b/iu;
/** Une heure ou un nombre compte pour un mot, quels que soient ses morceaux. */
const ecrits = (texte: string): number => texte.replace(/\d(?:[\d\s.,:h]*\d)?/gu, 'n').match(/[\p{L}\p{N}]+/gu)?.length ?? 0;

/** Ce que le son en dit (`CouperLaParole`). */
export interface Coupure {
  /** La voix a continué après qu'il s'est tu. */
  continue: boolean;
  /** Ce qui l'a coupé était aussi fort que la personne d'habitude. */
  commeElle: boolean;
}

/**
 * Ce que quelqu'un a dit, sans ce que le micro a repris de Jarvis. Vide : c'était lui. Le son décide d'abord : coupé, il se
 * tait, donc une voix qui continue est celle de quelqu'un, même si elle reprend ses mots pour le corriger (« demain à 10 h »,
 * « éteins la lumière du salon »). Un « stop » dit par-dessus sa voix reste un « stop », où qu'il soit écrit dans la phrase.
 */
export function sansSonEcho(entendu: string, dit: string | null, son: Coupure): string {
  if (!dit || demandeArret(entendu)) return entendu;
  const siens = motsDits(dit);
  const mots = entendu.trim().split(/\s+/u);
  for (let n = Math.min(4, mots.length - 1); n >= 1; n -= 1) {
    for (let debut = mots.length - n; debut >= 0; debut -= 1) {
      const arret = mots.slice(debut, debut + n).join(' ');
      // « annule le minuteur » est un ordre entier : seuls « stop » et « tais-toi » valent au milieu d'une phrase.
      if (debut + n < mots.length && !/^(?:stop|tais)/iu.test(arret)) continue;
      const reste = motsDits([...mots.slice(0, debut), ...mots.slice(debut + n)].join(' '));
      if (demandeArret(arret) && !seSuivent(motsDits(arret), siens) && reste.length > 0 && aPeuPres(reste, siens)) return arret;
    }
  }
  const eux = motsDits(entendu);
  if (eux.length === 0) return entendu;
  const demande = DEMANDE.test(dit);
  // Un bruit long l'a coupé, et seule la fin de sa phrase s'est entendue : au moins quatre mots, exactement les siens.
  if (son.continue) return !demande && eux.length >= 4 && seSuivent(eux, siens) ? '' : entendu;
  if (demande && ecrits(entendu) < 3) return entendu;
  // Aussi fort qu'elle d'habitude : un ou deux mots (« pourquoi ? ») sont d'elle, sauf un nombre qu'il vient de lire ;
  // et un nombre qu'il n'a pas dit le corrige.
  const nombres = eux.filter((mot) => NOMBRES.has(mot));
  if (son.commeElle && (eux.length < 3 ? nombres.length === 0 : nombres.some((mot) => !siens.includes(mot)))) return entendu;
  return aPeuPres(eux, siens) ? '' : entendu;
}
