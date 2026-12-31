import { useEffect, useRef, useState } from 'react';
import { lireStl, type AtelierEtat } from '@jarvis/core';
import type { ChatItem } from '@/hooks/useChat';
import { voixSortante } from '@/voice/voixSortante';
import { avancerMoments, cadence, type Situation } from './cadence';
import { maillageCode, pointsPiece } from './points';
import { NUEE, type Moment } from './reglages';
import { SphereGl } from './sphereGl';

/** Ce que la sphère coûte, pour le panneau « Machine » : relu quand on le regarde, jamais un rendu de React par image. */
export interface MesureSphere {
  imagesParSeconde: number;
  /** Millisecondes de carte graphique par image ; `null` : pas mesurable sur ce PC. */
  coutMs: number | null;
  /** La taille dessinée, en pixels. */
  largeur: number;
  hauteur: number;
  /** Pas de WebGL 2 : la fenêtre marche sans sphère. */
  absente: boolean;
}

/** Au-delà, chercher les arêtes prendrait trop longtemps dans la fenêtre. */
const TRIANGLES_MAX = 80_000;

/** Une carte graphique qui lâche la toile à répétition a mieux à faire. */
const PERTES_MAX = 5;

type EtatPiece = Extract<AtelierEtat, { etape: 'piece' }>;

/** La pièce de l'atelier dont la discussion parle : la dernière montrée, la version choisie. Rien d'autre n'est inventé. */
export function derniere(items: readonly ChatItem[]): { dossier: string; stl: string } | null {
  const etat = items.findLast((item): item is Extract<ChatItem, { kind: 'atelier' }> => item.kind === 'atelier')?.etat as EtatPiece | undefined;
  const version = etat?.versions.find((one) => one.numero === etat.versionChoisie) ?? etat?.versions.at(-1);
  return etat && version?.stl ? { dossier: etat.dossier, stl: version.stl } : null;
}

export function SphereNuee({
  situation,
  voix,
  piece,
  code = false,
  equipe = false,
  mesure,
  className,
}: {
  situation: Situation;
  /** Niveau du micro ou de la voix, de 0 à 1. */
  voix: number;
  piece: { dossier: string; stl: string } | null;
  /** Le côté développement : le signe du code au milieu, à la place de la pièce. */
  code?: boolean;
  /** Une équipe travaille vraiment. */
  equipe?: boolean;
  mesure: { current: MesureSphere };
  className?: string;
}) {
  const cadre = useRef<HTMLDivElement>(null);
  const [gl, setGl] = useState<SphereGl | null>(null);
  const courante = useRef({ situation, voix, equipe });
  courante.current = { situation, voix, equipe };
  const vie = useRef({ vaut: 0, vise: 0 });
  /** Combien de fois la carte graphique a repris la toile (pilote relancé, mémoire pleine) ; au-delà, la fenêtre s'en passe. */
  const [pertes, setPertes] = useState(0);
  const reveiller = useRef<() => void>(() => undefined);

  useEffect(() => {
    const lieu = cadre.current;
    if (!lieu) return;
    // Une toile neuve à chaque fois : rendue, sa carte graphique ne se reprend pas.
    const node = document.createElement('canvas');
    lieu.append(node);
    let dessin: SphereGl;
    try {
      dessin = new SphereGl(node);
    } catch (error) {
      console.warn('[nuee]', error);
      mesure.current = { ...mesure.current, absente: true };
      node.remove();
      return;
    }
    setGl(dessin);
    let reprise = 0;
    const perdue = (): void => {
      if (demande) cancelAnimationFrame(demande);
      demande = 0;
      reveiller.current = () => undefined;
      node.remove();
      mesure.current = { ...mesure.current, imagesParSeconde: 0, absente: pertes >= PERTES_MAX };
      if (pertes < PERTES_MAX) reprise = window.setTimeout(() => setPertes(pertes + 1), 4_000);
    };
    node.addEventListener('webglcontextlost', perdue);
    // Le temps de la sphère n'avance que quand elle se dessine : elle repart d'où elle s'était figée.
    let temps = 12;
    let poids: Record<Moment, number> = { attend: 1, ecoute: 0, reflechit: 0, parle: 0 };
    let niveau = 0;
    let or = 0;
    let avant = 0;
    let demande = 0;
    let comptees = 0;
    let depuis = 0;
    const image = (ecoule: number): void => {
      const { situation: vue, voix: entendue, equipe: auTravail } = courante.current;
      // Son tour de parler : le bord suit sa voix à lui.
      const brut = vue.moment === 'parle' ? voixSortante.niveau() : entendue;
      or += ((auTravail ? 1 : 0) - or) * (vue.sansAnimation ? 1 : 1 - Math.exp(-ecoule * 3));
      temps += ecoule;
      poids = avancerMoments(poids, vue.moment, ecoule);
      niveau += (brut - niveau) * (1 - Math.exp(-ecoule * 14));
      const { current: v } = vie;
      v.vaut += Math.max(-ecoule * 1.6, Math.min(ecoule * 0.7, v.vise - v.vaut));
      dessin.dessiner({ temps, voix: niveau, poids, piece: v.vaut, equipe: or });
    };
    const mesurer = (): void => {
      if (!node.isConnected) return;
      const box = lieu.getBoundingClientRect();
      const densite = Math.min(window.devicePixelRatio || 1, NUEE.densiteEcranMax);
      dessin.taille(box.width * densite, box.height * densite);
      mesure.current = { ...mesure.current, largeur: node.width, hauteur: node.height };
      // La taille a changé : l'image d'avant est effacée, une neuve est due même figée.
      image(0);
    };
    const tour = (maintenant: number): void => {
      demande = 0;
      const rythme = cadence(courante.current.situation);
      if (rythme === 0) {
        avant = 0;
        depuis = 0;
        mesure.current = { ...mesure.current, imagesParSeconde: 0 };
        return;
      }
      demande = requestAnimationFrame(tour);
      const ecoule = avant ? (maintenant - avant) / 1000 : 1 / rythme;
      // Un peu de marge : à 60 images par seconde, l'écran tombe pile un coup sur deux.
      if (avant && ecoule < 1 / rythme - 0.004) return;
      avant = maintenant;
      image(Math.min(ecoule, 0.1));
      comptees += 1;
      if (!depuis) {
        depuis = maintenant;
        comptees = 0;
      } else if (maintenant - depuis >= 1000) {
        mesure.current = { ...mesure.current, imagesParSeconde: Math.round((comptees * 1000) / (maintenant - depuis)), coutMs: dessin.cout };
        depuis = maintenant;
        comptees = 0;
      }
    };
    reveiller.current = () => {
      // Sans animation, un changement (la pièce arrive, Jarvis réfléchit) se voit d'un coup, sur une seule image.
      if (courante.current.situation.sansAnimation) {
        const { moment } = courante.current.situation;
        poids = { attend: 0, ecoute: 0, reflechit: 0, parle: 0, [moment]: 1 };
        vie.current.vaut = vie.current.vise;
        image(0);
        return;
      }
      if (!demande && cadence(courante.current.situation) > 0) demande = requestAnimationFrame(tour);
    };
    mesurer();
    const observer = new ResizeObserver(mesurer);
    observer.observe(lieu);
    reveiller.current();
    return () => {
      node.removeEventListener('webglcontextlost', perdue);
      window.clearTimeout(reprise);
      observer.disconnect();
      if (demande) cancelAnimationFrame(demande);
      reveiller.current = () => undefined;
      dessin.jeter();
      node.remove();
      setGl(null);
    };
  }, [mesure, pertes]);

  useEffect(() => reveiller.current(), [situation, equipe]);

  const nom = code ? '{/}' : piece ? `${piece.dossier}/${piece.stl}` : '';
  useEffect(() => {
    if (!gl) return;
    vie.current.vise = 0;
    if (code) {
      gl.montrerPiece(pointsPiece(maillageCode(), NUEE.piece), true);
      vie.current = { vaut: 0, vise: 1 };
      reveiller.current();
      return;
    }
    const api = window.jarvis.atelier;
    if (!piece || !api) {
      reveiller.current();
      return;
    }
    let fini = false;
    void api
      .fichier(piece.dossier, piece.stl)
      .then((lu) => {
        if (fini || !lu.ok) return;
        const maillage = lireStl(lu.data);
        if (maillage.triangles > TRIANGLES_MAX) return;
        gl.montrerPiece(pointsPiece(maillage, NUEE.piece));
        vie.current = { vaut: 0, vise: 1 };
        reveiller.current();
      })
      .catch(() => undefined);
    return () => {
      fini = true;
    };
    // `nom` dit la pièce : l'objet, lui, est neuf à chaque rendu.
  }, [gl, nom]);

  return <div ref={cadre} className={className} aria-hidden data-nuee-sphere />;
}
