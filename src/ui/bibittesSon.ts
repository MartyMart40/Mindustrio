/**
 * Voix des bibittes côté interface : décompte de ce qui est à l'écran (couche essaim), cris d'éclosion par famille,
 * rugissement des méga qui entrent en combat, stridulation des morts. Lecture seule de la simulation.
 * Les décisions (famille, plafonds, intervalles) sont dans voixBibittesMath.ts ; les limites de voix dans Sfx.play.
 */
import { CREATURES } from '../content/content';
import type { Creature } from '../sim/types';
import type { Sfx } from './audio';
import {
  SANS_CRI_ECLOSION, chanceStridulation, compterVisibles, criEclosion, dansCadre, entreEnCombat, familleDe, peutRugir,
  type BibitteVue, type Cadre,
} from './voixBibittesMath';

/** volume d'un son venu du champ de vision, puis de hors champ (il s'entend à peine) */
const VOL_VUE = 0.8;
const VOL_HORS = 0.25;

export class SuiviBibittes {
  /** cible précédente de chaque bibitte connue (détection des éclosions et des entrées en combat) */
  private vus = new Map<number, number>();
  private source: Map<number, Creature> | null = null;
  private rugi = new Map<number, number>();
  private morts: number[] = [];
  private tampon: BibitteVue[] = [];

  /** oublie tout : nouvelle partie ou nouvelle planète */
  reset(): void { this.vus.clear(); this.rugi.clear(); this.morts.length = 0; this.source = null; }

  /**
   * À appeler quelques fois par seconde : met à jour la couche essaim et joue les cris d'éclosion et rugissements.
   * La toute première lecture d'une partie (ou après un changement de planète) ne crie pas : tout existe déjà.
   */
  mettreAJour(sfx: Sfx, creatures: Map<number, Creature>, cadre: Cadre, now: number): void {
    const amorce = this.source === creatures;
    if (this.source !== creatures) { this.vus.clear(); this.rugi.clear(); this.source = creatures; }
    const liste = this.tampon;
    liste.length = 0;
    const presents = new Set<number>();
    for (const c of creatures.values()) {
      const def = CREATURES[c.type];
      if (!def) continue;
      presents.add(c.id);
      const fam = familleDe(def);
      const vue = dansCadre(c.x, c.y, cadre);
      liste.push({ x: c.x, y: c.y, traits: def, poids: def.weight, enfouie: c.burrow === true });
      const avant = this.vus.get(c.id);
      this.vus.set(c.id, c.target);
      if (avant === undefined) {
        // nouvelle venue : cri d'éclosion (les méga ont déjà le leur par l'événement de la simulation)
        if (amorce && fam !== 'mega' && !SANS_CRI_ECLOSION.includes(c.type)) sfx.play(criEclosion(fam), vue ? VOL_VUE : VOL_HORS);
      } else if (fam === 'mega' && entreEnCombat(avant, c.target) && peutRugir(now, this.rugi.get(c.id))) {
        this.rugi.set(c.id, now);
        sfx.play('rugissement', vue ? 1 : VOL_HORS);
      }
    }
    for (const id of this.vus.keys()) if (!presents.has(id)) { this.vus.delete(id); this.rugi.delete(id); }
    sfx.setBibittes(compterVisibles(liste, cadre));
  }

  /** Mort d'une bibitte (effet « mort » de la simulation) : stridulation, seulement à l'écran et de moins en moins en cascade. */
  mort(sfx: Sfx, id: string | undefined, surEcran: boolean, now: number, tirage: number): void {
    if (!surEcran || id === undefined) return;
    const def = CREATURES[id as keyof typeof CREATURES];
    if (!def) return;
    while (this.morts.length && now - this.morts[0] >= 1000) this.morts.shift();
    const chance = chanceStridulation(this.morts.length);
    this.morts.push(now);
    if (tirage < chance) sfx.stridule(familleDe(def), VOL_VUE);
  }
}
