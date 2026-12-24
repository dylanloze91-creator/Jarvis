/**
 * Les images déjà faites par Jarvis Imager (24 décembre 2026, outils manquants, lot 3b) : les
 * retrouver, les montrer sur le PC ou sur le téléphone, refaire ou modifier l'une d'elles.
 *
 * - Les images viennent du dossier d'Imager, jamais d'ailleurs (`ImagesService.recentImages`).
 * - Les mots de l'utilisateur passent avant ceux du modèle : pour dire laquelle, et ce qui change.
 * - « Refaire » repart de la demande gardée dans le `.txt` ; Imager écrit la consigne. L'image d'avant
 *   n'est jamais remplacée.
 */
import { basename, extname } from 'node:path';
import { z } from 'zod';
import {
  defineTool,
  foldRequest,
  IMAGE_LIST_TOOL,
  IMAGE_REMAKE_TOOL,
  IMAGE_SHOW_TOOL,
  madeImageLabel,
  readImageChange,
  searchMadeImages,
  toolFailure,
  toolSuccess,
  toolUnverified,
  whichImage,
  type MadeImage,
  type RegisteredTool,
  type ToolContext,
  type ToolResult,
} from '@jarvis/core';
import { choosePhone, type PhoneSendPort } from './fichiers.js';

/** Ce qu'Imager rend quand il a refait une image. */
export interface RemadeImage {
  /** La phrase d'Imager (fichiers, durée, modèle…). */
  text: string;
  path: string;
}

export interface TeamImagesPort {
  /** Le module images est allumé dans les réglages. */
  enabled(): boolean;
  /** Les images d'Imager, la plus récente d'abord. */
  recent(max: number): Promise<MadeImage[]>;
  /** Refait cette image avec ce changement. Lève une erreur française si Forge échoue. */
  remake(image: MadeImage, change: string, context: { onProgress?: (message: string) => void; signal?: AbortSignal }): Promise<RemadeImage>;
  /** Traduit l'erreur d'Imager en échec d'outil (même phrase que `generer_image`). */
  failure(error: unknown): ToolResult;
  /** Ouvre l'image dans la visionneuse. Rend '' si Windows a accepté, sinon son message. */
  openPath(path: string): Promise<string>;
  /** Le réglage « ouvrir l'image dès qu'elle est faite ». */
  opensAfter(): boolean;
  windowTitled?(title: string): Promise<boolean>;
  phone: PhoneSendPort;
}

/** Images relues au plus pour retrouver « celle du renard ». */
const SEARCHED = 300;

function refused(sentence: string, technical: string): ToolResult {
  return toolFailure('definitive', sentence, technical);
}

const at = (image: MadeImage): string => {
  const date = new Date(image.madeAt);
  const today = new Date();
  const days = Math.round((new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime() - new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()) / 86_400_000);
  const hour = `${date.getHours()} h ${String(date.getMinutes()).padStart(2, '0')}`;
  const day = days === 0 ? 'aujourd’hui' : days === 1 ? 'hier' : `le ${date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}`;
  return `${day} à ${hour}`;
};

const named = (image: MadeImage): string => `« ${madeImageLabel(image)} » (${at(image)})`;

const NONE = 'Échec : je n’ai trouvé aucune image faite par Jarvis Imager.';

const WHICH = z.string().max(80).optional().describe('Laquelle : « dernière » (par défaut), un numéro de la liste, ou un mot de la demande (« renard »).');

/** Demandé explicitement sur le téléphone, ou dit au téléphone lui-même. */
const ON_PHONE = /\b(?:tele?phone|telefone?|tel|iphone|portable|mobile)\b/u;
const ON_PC = /\b(?:pc|ordi|ordinateur|ecran)\b/u;

export function createTeamImageTools(port: TeamImagesPort): RegisteredTool[] {
  const available = {
    isAvailable: () => port.enabled(),
    unavailableMessage: 'Jarvis Imager est coupé : il s’allume dans Réglages, Services, Jarvis Imager.',
  };

  const find = async (context: ToolContext, given: string | undefined): Promise<MadeImage | ToolResult> => {
    const images = await port.recent(SEARCHED);
    if (!images.length) return refused(NONE, 'dossier des images vide');
    const which = whichImage(context.turn?.request ?? '', given);
    if ('rank' in which) {
      const image = images[which.rank - 1];
      return image ?? refused(`Échec : je n’ai que ${images.length} image${images.length > 1 ? 's' : ''} d’Imager.`, `rang ${which.rank}`);
    }
    const matches = searchMadeImages(images, which.words);
    return matches[0] ?? refused(`Échec : aucune image d’Imager ne parle de « ${which.words} ». La dernière : ${named(images[0]!)}.`, 'aucune image avec ces mots');
  };

  return [
    defineTool({
      ...available,
      name: IMAGE_LIST_TOOL,
      description: 'Retrouve les images déjà faites par Jarvis Imager : la liste des dernières, ou celles qui parlent d’un mot. N’en crée aucune.',
      risk: 'safe',
      schema: z.object({
        nombre: z.number().int().min(1).max(10).default(5).describe('Combien, 5 par défaut.'),
        mots: z.string().max(80).optional().describe('Un mot de la demande, pour en chercher une : « renard ».'),
      }),
      execute: async ({ nombre, mots }) => {
        const all = await port.recent(SEARCHED);
        if (!all.length) return refused(NONE, 'dossier des images vide');
        const found = mots?.trim() ? searchMadeImages(all, mots) : all;
        if (!found.length) return toolSuccess(`Aucune image ne parle de « ${mots!.trim()} ». La dernière : ${named(all[0]!)}.`, { images: [] });
        const shown = found.slice(0, nombre);
        const title = mots?.trim()
          ? `${found.length} image${found.length > 1 ? 's' : ''} avec « ${mots.trim()} » :`
          : shown.length > 1
            ? `Les ${shown.length} dernières images :`
            : 'La dernière image :';
        return toolSuccess([title, ...shown.map((image) => `${all.indexOf(image) + 1}. ${named(image)} : ${image.path}`)].join('\n'), {
          images: shown.map((image) => image.path),
        });
      },
    }),

    defineTool({
      ...available,
      name: IMAGE_SHOW_TOOL,
      description: 'Montre une image déjà faite par Jarvis Imager : à l’écran du PC, ou envoyée sur le téléphone. La dernière par défaut.',
      risk: 'safe',
      schema: z.object({
        image: WHICH,
        ou: z.enum(['pc', 'telephone']).optional().describe('telephone : l’envoyer sur le téléphone. pc par défaut.'),
      }),
      summarize: ({ ou }) => (ou === 'telephone' ? 'Montrer une image d’Imager sur le téléphone.' : 'Montrer une image d’Imager.'),
      execute: async ({ image, ou }, context) => {
        const found = await find(context, image);
        if (!('path' in found)) return found;
        const said = foldRequest(context.turn?.request ?? '');
        const place = context.turn?.place ?? 'fenetre';
        const toPhone = ON_PHONE.test(said) || (ou === 'telephone' && !ON_PC.test(said));

        // Dit au téléphone : l'image part avec la réponse (`phone/partage.ts` remplace son chemin par le fichier).
        if (place === 'telephone' && !ON_PC.test(said)) return toolSuccess(`Voici ${named(found)} : ${found.path}`, { path: found.path });

        if (toPhone) {
          const phone = choosePhone(port.phone, said, 'l’image n’est pas partie');
          if (!('id' in phone)) return phone;
          const sent = port.phone.send(phone.id, found.path);
          if (!sent) return refused(`Échec : l’image ${named(found)} n’a pas pu être préparée pour le téléphone.`, 'refusée par le partage');
          const told = await port.phone.notify(phone.id, sent).catch(() => false);
          return toolSuccess(
            told
              ? `Envoyée sur « ${phone.name} » : ${named(found)}. Une notification est partie : touche-la, ou ouvre Jarvis sur le téléphone.`
              : `Prête sur « ${phone.name} » : ${named(found)}. Aucune notification n’est partie : ouvre la page de Jarvis sur le téléphone pour la voir.`,
            { path: found.path, telephone: phone.name },
          );
        }

        const refusal = await port.openPath(found.path);
        if (refusal) return refused(`Échec : Windows n’a pas ouvert l’image ${named(found)}. Elle est ici : ${found.path}`, refusal);
        const name = basename(found.path, extname(found.path));
        const seen = await port.windowTitled?.(name).catch(() => false);
        if (seen) return toolSuccess(`À l’écran du PC : ${named(found)}. Fichier : ${found.path}`, { path: found.path });
        return toolUnverified(`J’ai demandé à Windows d’ouvrir l’image ${named(found)}, ${found.path}`, { path: found.path });
      },
    }),

    defineTool({
      ...available,
      name: IMAGE_REMAKE_TOOL,
      description:
        'Refait ou modifie une image déjà faite par Jarvis Imager, à partir de sa demande d’origine (« le toit en jaune », « plus sombre », « en 16:9 »). Une à trois minutes. L’image d’avant est gardée.',
      risk: 'safe',
      schema: z.object({
        changement: z.string().max(300).optional().describe('Ce qui change, avec les mots de l’utilisateur : « le toit en jaune ». Vide : la même demande, une autre image.'),
        image: WHICH,
      }),
      summarize: ({ changement }) => `Jarvis Imager refait une image${changement?.trim() ? ` : « ${changement.trim()} »` : ''}.`,
      execute: async ({ changement, image }, context) => {
        const found = await find(context, image);
        if (!('path' in found)) return found;
        if (!found.request) {
          return refused(
            `Échec : je n’ai pas gardé la demande de cette image, faite ${at(found)} : aucun fichier texte à côté. Décris-moi ce que tu veux voir et j’en fais une nouvelle.`,
            'pas de fichier .txt',
          );
        }
        const change = readImageChange(context.turn?.request ?? '') ?? changement?.trim() ?? '';
        try {
          const made = await port.remake(found, change, {
            ...(context.onProgress ? { onProgress: context.onProgress } : {}),
            ...(context.signal ? { signal: context.signal } : {}),
          });
          if (port.opensAfter()) await port.openPath(made.path).catch(() => undefined);
          return toolSuccess(
            `${change ? `Refaite avec « ${change} »` : 'Refaite, avec la même demande'}, à partir de ${named(found)}. L’image d’avant est gardée.\n${made.text}`,
            { path: made.path, avant: found.path },
          );
        } catch (error) {
          return port.failure(error);
        }
      },
    }),
  ];
}
