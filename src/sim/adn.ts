/**
 * ADN : effet cumulé du rang d'une famille d'organes (voir ADN dans content.ts). Pur, sans tirage : le rang est lu dans
 * les Mods (adnEpine, adnAiguillon, adnAcide, adnFouet, adnParoi), additifs de base 0. Les tableaux sont précalculés.
 */
import { ADN, FAMILLES_ADN } from '../content/content';
import type { FamilleAdnId } from '../content/content';
import type { Mods, OrganId } from './types';

/**
 * Effet cumulé d'un rang. degats, cadence, portee, pv s'additionnent d'un rang à l'autre ; perce, arc (cibles au total, 1 = aucun effet),
 * zone et ronces sont ceux du dernier rang qui les définit.
 */
export interface AdnEffet {
  degats: number; cadence: number; portee: number; pv: number;
  perce: number; percePart: number; arc: number; arcPart: number; zone: number; ronces: number;
}
const ZERO: AdnEffet = Object.freeze({ degats: 0, cadence: 0, portee: 0, pv: 0, perce: 1, percePart: 0, arc: 1, arcPart: 0, zone: 0, ronces: 0 });

/** CUMUL[famille][rang] : effet cumulé, rang 0 = nul. */
const CUMUL = {} as Record<FamilleAdnId, AdnEffet[]>;
/** organe -> famille. */
const FAMILLE_DE = new Map<string, FamilleAdnId>();
for (const id of FAMILLES_ADN) {
  const f = ADN.familles[id];
  const t: AdnEffet[] = [ZERO];
  const cur = { ...ZERO };
  for (const r of f.rangs) {
    cur.degats += r.degats ?? 0; cur.cadence += r.cadence ?? 0; cur.portee += r.portee ?? 0; cur.pv += r.pv ?? 0;
    if (r.perce) { cur.perce = r.perce.n; cur.percePart = r.perce.part; }
    if (r.arc) { cur.arc = r.arc.n; cur.arcPart = r.arc.part; }
    if (r.zone !== undefined) cur.zone = r.zone;
    if (r.ronces !== undefined) cur.ronces = r.ronces;
    t.push(Object.freeze({ ...cur }));
  }
  CUMUL[id] = t;
  for (const o of f.organes) FAMILLE_DE.set(o, id);
}

/** Famille d'un organe, ou undefined. */
export const familleAdn = (type: OrganId): FamilleAdnId | undefined => FAMILLE_DE.get(type);

/** Rang courant d'une famille (0 à 5). */
export function rangFamille(mods: Mods, id: FamilleAdnId): number {
  const n = mods[ADN.familles[id].mod];
  return n > 0 ? Math.min(ADN.familles[id].rangs.length, Math.floor(n)) : 0;
}

/** Effet cumulé de l'ADN sur un organe de ce type (nul hors des familles). */
export function adnEffet(mods: Mods, type: OrganId): AdnEffet {
  const f = FAMILLE_DE.get(type);
  return f === undefined ? ZERO : CUMUL[f][rangFamille(mods, f)];
}

/** Effet cumulé d'une famille à un rang donné (pour l'interface et les tests). */
export const adnEffetRang = (id: FamilleAdnId, rang: number): AdnEffet => CUMUL[id][Math.max(0, Math.min(rang, CUMUL[id].length - 1))];

/** Effet de l'ADN sur le fouet du cerveau : celui de la famille des Fouets. */
export const adnFouetCerveau = (mods: Mods): AdnEffet => adnEffet(mods, 'nodule');

/** Ronces des parois (dégâts rendus à l'humain qui les frappe) : 0 sans le rang 3 des Carapaces. */
export const adnRonces = (mods: Mods): number => CUMUL.paroi[rangFamille(mods, 'paroi')].ronces;

/** Total des rangs d'ADN acquis (toutes familles). */
export function rangsAdn(mods: Mods): number {
  let n = 0;
  for (const id of FAMILLES_ADN) n += rangFamille(mods, id);
  return n;
}
