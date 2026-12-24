/** Ce que les outils d'images des équipes demandent à Jarvis Imager (`tools/equipes/images.ts`). */
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { isSafeModelFileName, parseSidecar, planImageRemake } from '@jarvis/core';
import { imagesFailure } from '../tools/images.js';
import type { TeamImagesPort } from '../tools/equipes/images.js';
import { describeDirectResult, describeImagesResult, type ImagesService } from './ImagesService.js';
import { ForgeError } from './ForgeClient.js';

export function createImagesPort(service: ImagesService, rest: Pick<TeamImagesPort, 'openPath' | 'windowTitled' | 'phone'>): TeamImagesPort {
  return {
    ...rest,
    enabled: () => service.isEnabled(),
    recent: (max) => service.recentImages(max),
    opensAfter: () => service.settings().openAfterGeneration,
    failure: imagesFailure,
    remake: async (image, change, context) => {
      const sidecar = parseSidecar(await readFile(image.path.replace(/\.png$/iu, '.txt'), 'utf8').catch(() => ''));
      if (!sidecar) throw new ForgeError('http', 'La demande de cette image n’est plus lisible : rien n’a été refait.');
      const plan = planImageRemake(sidecar, change);
      // Faite à partir d'une photo : on repart de la même photo, recopiée dans le dossier des images.
      const photo = plan.source && service.isInsideOutputRoot(plan.source.path) && existsSync(plan.source.path) ? plan.source : null;
      if (photo) {
        const result = await service.generate(
          {
            prompt: plan.request,
            project: plan.project,
            ...(plan.seed !== undefined ? { seed: plan.seed } : {}),
            initImage: { path: photo.path, ...(photo.fidelity !== undefined ? { fidelity: photo.fidelity } : {}) },
          },
          context,
        );
        return { text: describeImagesResult(result), path: result.files[0]!.png };
      }
      const result = await service.generateDirect(
        {
          prompt: plan.request,
          negative: plan.negative,
          project: plan.project,
          ...(plan.seed !== undefined ? { seed: plan.seed } : {}),
          ...(plan.format ? { format: plan.format } : {}),
          ...(plan.checkpoint && isSafeModelFileName(plan.checkpoint) && service.hasCheckpoint(plan.checkpoint) ? { checkpoint: plan.checkpoint } : {}),
          ...(plan.lora && isSafeModelFileName(plan.lora.name) ? { loras: [plan.lora] } : {}),
          ...(plan.asIs
            ? {
                improve: false,
                ...(plan.asIs.steps ? { steps: plan.asIs.steps } : {}),
                ...(plan.asIs.cfg ? { cfg: plan.asIs.cfg } : {}),
                ...(plan.asIs.sampler ? { sampler: plan.asIs.sampler } : {}),
                ...(plan.asIs.scheduler ? { scheduler: plan.asIs.scheduler } : {}),
              }
            : { improve: true }),
        },
        context,
      );
      return { text: describeDirectResult(result), path: result.files[0]!.png };
    },
  };
}
