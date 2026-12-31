/** Le chef d'atelier se lève, va se placer devant celui qui est bloqué, et revient. Aucune décision ici : on lui dit devant qui. */
import { Acteur } from './reunion.js';
import { aCote, depuis, longueur } from './plan.js';
import { doux } from './pose.js';

const angle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
/** Là où l'on se tient pour parler à quelqu'un assis à son bureau, sans le cacher : au coin, puis de côté, puis en face. */
const COINS = [[1.2, 0.95], [-1.2, 0.95], [1.25, 0.35], [-1.25, 0.35], [0.7, 1.42], [-0.7, 1.42], [0, 1.45]];

/** Où se placer devant `poste`, et par où y aller. `null` : aucun passage. */
export function placeDevant(plan, departs, poste) {
  for (const [dx, dz] of COINS) {
    const la = depuis(poste, dx, dz);
    if (!plan.libre(la)) continue;
    const routes = departs.map((d) => plan.chemin(d, la)).filter(Boolean).sort((a, b) => longueur(a) - longueur(b));
    if (routes.length) return { route: routes[0], ry: Math.atan2(poste.x - la.x, poste.z - la.z) };
  }
  return null;
}

export class Chef {
  /** `surBouge(chezLui)` : il quitte sa place ou la retrouve. */
  constructor(plan, cle, poste, surBouge = () => {}) {
    this.plan = plan;
    this.surBouge = surBouge;
    this.a = new Acteur(plan, cle, poste);
    this.devant = null; // la clé de celui devant qui il est, ou va
    this.debout = null; // le point où il se tient
  }

  get enRoute() {
    return this.a.etapes.length > 0;
  }

  /** `cible` : `{ cle, x, z, ry }`, ou `null` pour rentrer. `sauter` : sans marcher (animations coupées). */
  aller(cible, sauter = false) {
    // On ne change pas d'avis au milieu de la pièce : la prochaine lecture le redira.
    if (this.enRoute || (cible?.cle ?? null) === this.devant) return;
    const departs = this.debout ? [this.debout] : aCote(this.a.maison);
    if (cible) {
      const place = placeDevant(this.plan, departs, cible);
      if (!place) return;
      if (!this.debout) this.surBouge(false);
      this.#partir(place.route, { genre: 'tourner', ry: place.ry });
      this.debout = place.route.at(-1);
    } else {
      const retours = aCote(this.a.maison).map((p) => this.plan.chemin(this.debout, p)).filter(Boolean).sort((x, y) => longueur(x) - longueur(y));
      if (!retours.length) return;
      this.#partir(retours[0], { genre: 'asseoir', k: 0, a: this.a.maison });
      this.debout = null;
    }
    this.devant = cible?.cle ?? null;
    if (sauter) for (let n = 0; this.enRoute && n < 5000; n++) this.maj(0.05);
  }

  #partir(route, fin) {
    const { position, rotation } = this.a.g;
    const [un, deux] = route;
    this.a.etapes = [
      ...(this.debout ? [] : [{ genre: 'lever', k: 0, de: { x: position.x, z: position.z, ry: rotation.y }, a: { ...un, ry: deux ? Math.atan2(deux.x - un.x, deux.z - un.z) : rotation.y } }]),
      ...route.slice(1).map((p) => ({ genre: 'marcher', vers: p })),
      fin,
    ];
  }

  /** Avance de `dt` secondes. Vrai s'il a bougé de place. */
  maj(dt) {
    const e = this.a.etapes[0];
    if (e?.genre === 'tourner') {
      const { rotation } = this.a.g;
      e.de ??= rotation.y;
      e.k = Math.min(1, (e.k ?? 0) + dt / 0.5);
      rotation.y = e.de + angle(e.ry - e.de) * doux(e.k);
      this.a.vie.poser({ debout: 1 });
      if (e.k >= 1) this.a.etapes.shift();
      return true;
    }
    const bouge = this.a.maj(dt);
    if (e?.genre === 'asseoir' && !this.enRoute) this.surBouge(true);
    if (!e && this.debout) {
      // Il lui explique ce qui l'attend, de temps en temps.
      this.temps = (this.temps ?? 0) + dt;
      this.a.vie.poser({ debout: 1, geste: Math.max(0, Math.sin(this.temps * 0.7)) * 0.8 });
    }
    return bouge;
  }
}
