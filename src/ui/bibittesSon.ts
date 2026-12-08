/**
 * Voix des bibittes côté interface : décompte de ce qui est à l'écran (couche essaim), cris d'éclosion par famille,
 * rugissement des méga qui entrent en combat, stridulation des morts. Lecture seule de la simulation.
 * Les décisions (famille, plafonds, intervalles) sont dans voixBibittesMath.ts ; les limites de voix dans Sfx.play.
 */
import { CREATURES } from '../content/content';
import type { Creature } from '../sim/types';
import type { Sfx } from './audio';
import {
  MAX_EBLOUIES_PAR_PASSAGE, SANS_CRI_ECLOSION, chanceStridulation, changementNoctule, compterVisibles, criEclosion,
  dansCadre, entreEnCombat, familleDe, peutFroisser, peutRugir, volumeReveil,
  type BibitteVue, type Cadre, type EtatNoctule,
} from './voixBibittesMath';

/** volume d'un cri ; la distance au centre de l'écran et le zoom l'atténuent ensuite (voir bruitages.ts) */
const VOL_VUE = 0.8;

export class SuiviBibittes {
  /** cible précédente de chaque bibitte connue (détection des éclosions et des entrées en combat) */
  private vus = new Map<number, number>();
  private source: Map<number, Creature> | null = null;
  private rugi = new Map<number, number>();
  private morts: number[] = [];
  /** état précédent de chaque noctule (sommeil, éblouissement) pour entendre les réveils et les éblouissements */
  private noctules = new Map<number, EtatNoctule>();
  private dernierAiles = 0;
  private tampon: BibitteVue[] = [];

  /** oublie tout : nouvelle partie ou nouvelle planète */
  reset(): void { this.vus.clear(); this.rugi.clear(); this.noctules.clear(); this.dernierAiles = 0; this.morts.length = 0; this.source = null; }

  /**
   * À appeler quelques fois par seconde : met à jour la couche essaim et joue les cris d'éclosion et rugissements.
   * La toute première lecture d'une partie (ou après un changement de planète) ne crie pas : tout existe déjà.
   */
  mettreAJour(sfx: Sfx, creatures: Map<number, Creature>, cadre: Cadre, now: number): void {
    const amorce = this.source === creatures;
    if (this.source !== creatures) { this.vus.clear(); this.rugi.clear(); this.noctules.clear(); this.source = creatures; }
    const liste = this.tampon;
    liste.length = 0;
    const presents = new Set<number>();
    // noctules : réveillées ce passage (somme des positions pour le cri commun), éblouies jouées, éveillées à l'écran
    let nReveil = 0, rx = 0, ry = 0, nEbl = 0, eveillees = 0, ax = 0, ay = 0;
    for (const c of creatures.values()) {
      const def = CREATURES[c.type];
      if (!def) continue;
      presents.add(c.id);
      const fam = familleDe(def);
      liste.push({ x: c.x, y: c.y, traits: def, poids: def.weight, enfouie: c.burrow === true });
      const avant = this.vus.get(c.id);
      this.vus.set(c.id, c.target);
      if (avant === undefined) {
        // nouvelle venue : cri d'éclosion (les méga ont déjà le leur par l'événement de la simulation)
        if (amorce && c.type === 'noctule') sfx.playMonde('noctuleEclot', c.x, c.y, VOL_VUE);
        else if (amorce && fam !== 'mega' && !SANS_CRI_ECLOSION.includes(c.type)) sfx.playMonde(criEclosion(fam), c.x, c.y, VOL_VUE);
      } else if (fam === 'mega' && entreEnCombat(avant, c.target) && peutRugir(now, this.rugi.get(c.id))) {
        this.rugi.set(c.id, now);
        sfx.playMonde('rugissement', c.x, c.y);
      }
      if (c.type === 'noctule') {
        const apres: EtatNoctule = { perche: c.perche === true, ebloui: c.ebl !== undefined };
        const prec = this.noctules.get(c.id);
        this.noctules.set(c.id, apres);
        const surEcran = dansCadre(c.x, c.y, cadre);
        if (prec !== undefined && amorce) {
          const ch = changementNoctule(prec, apres);
          if (ch === 'reveil' && surEcran) { nReveil++; rx += c.x; ry += c.y; }
          else if (ch === 'eblouie' && surEcran && nEbl < MAX_EBLOUIES_PAR_PASSAGE) { nEbl++; sfx.playMonde('noctuleEbloui', c.x, c.y, VOL_VUE); }
        }
        if (!apres.perche && surEcran) { eveillees++; ax += c.x; ay += c.y; }
      }
    }
    for (const id of this.noctules.keys()) if (!presents.has(id)) this.noctules.delete(id);
    // un seul cri pour tout l'essaim qui se réveille, d'autant plus fort qu'il est nombreux
    if (nReveil > 0) sfx.playMonde('noctuleReveil', rx / nReveil, ry / nReveil, volumeReveil(nReveil));
    // froissement d'ailes discret, à intervalle lent, au centre de l'essaim éveillé
    if (peutFroisser(now, this.dernierAiles, eveillees)) { this.dernierAiles = now; sfx.playMonde('noctuleAiles', ax / eveillees, ay / eveillees, Math.min(1, 0.4 + 0.05 * eveillees)); }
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
