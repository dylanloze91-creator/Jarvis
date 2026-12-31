/**
 * « Où j'en étais ? » (carte 15a) : va chercher les listes, les notes, la mémoire et les cartes de l'équipe, et laisse le
 * cœur les dire (`packages/core/src/projets/`). Lecture seule, sans modèle ; rien n'est gardé ni écrit au journal.
 */
import { direPoint, ecrirePoint, lirePoint, type DemandePoint, type LearningRecord, type SourcesPoint } from '@jarvis/core';
import type { EquipeService } from '../equipe/service.js';
import type { PenseBeteService } from '../pensebete/service.js';

export interface ProjetsDeps {
  pensebete: Pick<PenseBeteService, 'pourLePoint'>;
  memoire: { listLearning(): Promise<readonly LearningRecord[]>; toldMemories(): Promise<readonly { text: string }[]> };
  /** La même lecture que « où en est l'équipe ? » (carte 11a). */
  equipe: Pick<EquipeService, 'pourLePoint'>;
  now?(): number;
  log?(line: string): void;
}

export class ProjetsService {
  constructor(private readonly deps: ProjetsDeps) {}

  regarde(dit: string): DemandePoint | null {
    return lirePoint(dit);
  }

  /** `oral` : une enceinte ou Siri, rien à l'écran. `null` : pas un projet connu, la phrase suit son chemin. */
  async repond(demande: DemandePoint, how: { oral: boolean; lisCartes?(): void }): Promise<string | null> {
    const illisibles: string[] = [];
    const lire = async <T>(quoi: string, work: () => Promise<T>, sinon: T): Promise<T> => {
      try {
        return await work();
      } catch (error) {
        this.deps.log?.(`[projets] ${quoi} : ${error instanceof Error ? error.name : 'erreur'}`);
        if (!illisibles.includes(quoi)) illisibles.push(quoi);
        return sinon;
      }
    };
    const { listes, rappels, notes, notesIllisibles } = await lire('tes listes et tes notes', () => this.deps.pensebete.pourLePoint(), { listes: [], rappels: [], notes: [], notesIllisibles: 0 });
    if (notesIllisibles) illisibles.push(notesIllisibles > 1 ? `${notesIllisibles} de tes notes` : 'une de tes notes');
    const sansEquipe = { listes, notes };
    // Les cartes ne se lisent (sur Internet) que si la question porte sur elles, ou sur tout.
    const pourLEquipe = demande.nom === null || /^(?:jarvis|vx)$/i.test(demande.nom.trim());
    if (!demande.sure && !pourLEquipe && !direPoint(demande, { ...sansEquipe, rappels: [], souvenirs: [], equipe: null, illisibles: [] }, this.now())) return null;
    if (pourLEquipe) how.lisCartes?.();
    const [equipe, souvenirs] = await Promise.all([
      pourLEquipe ? this.deps.equipe.pourLePoint().catch(() => 'panne' as const) : null,
      demande.nom === null ? [] : lire('ma mémoire', () => this.souvenirs(), []),
    ]);
    const sources: SourcesPoint = { ...sansEquipe, rappels, souvenirs, equipe, illisibles };
    const point = direPoint(demande, sources, this.now());
    if (!point) return null;
    return how.oral ? point.court : ecrirePoint(point);
  }

  /** Ce que l'utilisateur a dit et que rien n'a remplacé : ni doute, ni fiche périmée, ni conclusion d'une mission. */
  private async souvenirs(): Promise<SourcesPoint['souvenirs']> {
    const [fiches, dits] = await Promise.all([this.deps.memoire.listLearning(), this.deps.memoire.toldMemories()]);
    return [
      ...fiches
        .filter((one) => one.status === 'validated' && one.origin === 'user' && (one.type === 'fact' || one.type === 'preference') && !one.retained?.toConfirm)
        .map((one) => ({ texte: one.retained?.said || one.content, le: one.createdAt })),
      ...dits.map((one) => ({ texte: one.text, le: null })),
    ];
  }

  private now(): number {
    return (this.deps.now ?? Date.now)();
  }
}
