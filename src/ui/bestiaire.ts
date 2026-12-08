/**
 * Bestiaire : la liste de tout ce que le Codex dessine (créatures, humains, merveilles), son regroupement
 * et le registre des rencontres de la carrière. Module pur (aucun DOM, aucun canvas) : le dessin des
 * portraits est dans portraits.ts, l'affichage dans codex.ts.
 *
 * Le registre est gardé dans localStorage (`voracine.bestiaire.v1`) : il survit aux parties. Une fiche
 * entre au registre quand l'unité apparaît à l'écran (voir observerRencontres).
 */
import { CREATURES, HUMANS, ORGANS } from '../content/content';
import type { CreatureId, HumanId, OrganId } from '../sim/types';

export type GroupeId = 'bibittes' | 'volants' | 'megas' | 'humains' | 'vehicules' | 'boss' | 'merveilles';
export type TypeFiche = 'creature' | 'humain' | 'organe';
/** Décor derrière le portrait : herbe (marcheurs), ciel (volants), eau (Kraken), tapis vivant (organes). */
export type Milieu = 'herbe' | 'ciel' | 'eau' | 'tapis';

export const BESTIAIRE_KEY = 'voracine.bestiaire.v1';

export interface DefGroupe { id: GroupeId; titre: string }

/** Ordre d'affichage des groupes. */
export const GROUPES: DefGroupe[] = [
  { id: 'bibittes', titre: 'Bibittes' },
  { id: 'volants', titre: 'Volants' },
  { id: 'megas', titre: 'Mégas' },
  { id: 'humains', titre: 'Humains' },
  { id: 'vehicules', titre: 'Véhicules' },
  { id: 'boss', titre: 'Boss' },
  { id: 'merveilles', titre: 'Merveilles' },
];

/** Les organes-merveilles du stade 4 qui ont leur vignette. */
export const MERVEILLES: OrganId[] = ['arbremonde', 'arche', 'abysse'];

/** Les organes qui flottent dans le ciel et ont leur vignette, rangés avec les volants. */
export const ORGANES_VOLANTS: OrganId[] = ['vessie'];

/** Machines (roues, chenilles, rotors, jambes mécaniques) : groupe Véhicules. */
const VEHICULES = new Set<HumanId>(['marcheur', 'titan', 'drone', 'barge', 'camion']);

export interface FicheBestiaire {
  /** clé du registre : « c:rampant », « h:soldat », « o:arche » */
  cle: string;
  type: TypeFiche;
  id: string;
  nom: string;
  groupe: GroupeId;
  milieu: Milieu;
}

export function groupeCreature(id: CreatureId): GroupeId {
  const d = CREATURES[id];
  return d.mega === true ? 'megas' : d.flying === true ? 'volants' : 'bibittes';
}

export function groupeHumain(id: HumanId): GroupeId {
  const d = HUMANS[id];
  return d.boss === true ? 'boss' : VEHICULES.has(id) ? 'vehicules' : 'humains';
}

export function milieuCreature(id: CreatureId): Milieu {
  const d = CREATURES[id];
  return d.kraken === true ? 'eau' : d.flying === true ? 'ciel' : 'herbe';
}

export function milieuHumain(id: HumanId): Milieu { return HUMANS[id].flying === true ? 'ciel' : 'herbe'; }

export function milieuOrgane(id: OrganId): Milieu { return id === 'arche' || id === 'vessie' ? 'ciel' : id === 'abysse' ? 'eau' : 'tapis'; }

export const cleCreature = (id: string): string => 'c:' + id;
export const cleHumain = (id: string): string => 'h:' + id;
export const cleOrgane = (id: string): string => 'o:' + id;

/** Toutes les fiches du bestiaire, dans l'ordre des groupes puis du contenu. */
export function listeBestiaire(): FicheBestiaire[] {
  const out: FicheBestiaire[] = [];
  for (const id of Object.keys(CREATURES) as CreatureId[]) {
    out.push({ cle: cleCreature(id), type: 'creature', id, nom: CREATURES[id].name, groupe: groupeCreature(id), milieu: milieuCreature(id) });
  }
  for (const id of (Object.keys(HUMANS) as HumanId[]).sort((a, b) => HUMANS[a].fromWave - HUMANS[b].fromWave)) {
    out.push({ cle: cleHumain(id), type: 'humain', id, nom: HUMANS[id].name, groupe: groupeHumain(id), milieu: milieuHumain(id) });
  }
  for (const id of MERVEILLES) {
    if (!(id in ORGANS)) continue;
    out.push({ cle: cleOrgane(id), type: 'organe', id, nom: ORGANS[id].name, groupe: 'merveilles', milieu: milieuOrgane(id) });
  }
  for (const id of ORGANES_VOLANTS) {
    if (!(id in ORGANS)) continue;
    out.push({ cle: cleOrgane(id), type: 'organe', id, nom: ORGANS[id].name, groupe: 'volants', milieu: milieuOrgane(id) });
  }
  const rang = (g: GroupeId): number => GROUPES.findIndex((x) => x.id === g);
  return out.map((f, i) => ({ f, i })).sort((a, b) => rang(a.f.groupe) - rang(b.f.groupe) || a.i - b.i).map((x) => x.f);
}

/** Les fiches regroupées, dans l'ordre d'affichage ; un groupe vide est omis. */
export function groupesBestiaire(liste: FicheBestiaire[] = listeBestiaire()): { groupe: DefGroupe; fiches: FicheBestiaire[] }[] {
  const out: { groupe: DefGroupe; fiches: FicheBestiaire[] }[] = [];
  for (const g of GROUPES) {
    const fiches = liste.filter((f) => f.groupe === g.id);
    if (fiches.length) out.push({ groupe: g, fiches });
  }
  return out;
}

/** Ancre de la fiche détaillée dans le Codex (attribut data-bestiaire). */
export function ficheDe(type: TypeFiche, id: string): string { return (type === 'creature' ? 'c:' : type === 'humain' ? 'h:' : 'o:') + id; }

// ------------------------------------------------------------------ registre des rencontres

/** Ce dont le registre a besoin du stockage (localStorage, ou un faux dans les tests). */
export interface StockageBestiaire {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
}

function stockageDefaut(): StockageBestiaire | null {
  try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; }
}

/** Les unités déjà rencontrées dans la carrière. */
export class Registre {
  private vus = new Set<string>();
  private connues: Set<string>;

  constructor(private st: StockageBestiaire | null = stockageDefaut(), connues: string[] = listeBestiaire().map((f) => f.cle)) {
    this.connues = new Set(connues);
    if (!st) return;
    try {
      const raw = st.getItem(BESTIAIRE_KEY);
      if (!raw) return;
      const o = JSON.parse(raw) as unknown;
      const liste = o && typeof o === 'object' ? (o as { vus?: unknown }).vus : null;
      if (Array.isArray(liste)) for (const k of liste) if (typeof k === 'string' && this.connues.has(k)) this.vus.add(k);
    } catch { /* registre illisible : on repart vide */ }
  }

  a(cle: string): boolean { return this.vus.has(cle); }
  get taille(): number { return this.vus.size; }
  liste(): string[] { return Array.from(this.vus); }

  /** Note une rencontre. Vrai si c'est la première (et alors le registre est écrit). */
  noter(cle: string): boolean { return this.noterTous([cle]) > 0; }

  /** Note plusieurs rencontres d'un coup, une seule écriture. Rend le nombre de nouvelles. */
  noterTous(cles: Iterable<string>): number {
    let n = 0;
    for (const k of cles) if (this.connues.has(k) && !this.vus.has(k)) { this.vus.add(k); n++; }
    if (n > 0) this.sauver();
    return n;
  }

  private sauver(): void {
    if (!this.st) return;
    try { this.st.setItem(BESTIAIRE_KEY, JSON.stringify({ v: 1, vus: Array.from(this.vus) })); } catch { /* stockage plein ou bloqué */ }
  }
}

let partage: Registre | null = null;
/** Le registre de la carrière (un seul par page). */
export function registreBestiaire(): Registre {
  if (!partage) partage = new Registre();
  return partage;
}
/** Tests : oublie le registre partagé. */
export function oublierRegistre(): void { partage = null; }

/** Zone du monde visible à l'écran, en tuiles. */
export interface ZoneVue { x0: number; y0: number; x1: number; y1: number }

/**
 * Note ce qui est à l'écran : créatures et humains vivants dans la zone vue (marge de 2 tuiles), merveilles posées.
 * Une seule écriture si quelque chose de neuf est vu. Rend les clés neuves.
 */
export function observerRencontres(
  etat: { creatures: Map<number, { type: string; x: number; y: number; hp: number }>; humans: Map<number, { type: string; x: number; y: number; hp: number }>; organs: Map<number, { type: string; x: number; y: number }> },
  zone: ZoneVue, reg: Registre = registreBestiaire(),
): string[] {
  const m = 2;
  const dedans = (e: { x: number; y: number }): boolean => e.x >= zone.x0 - m && e.x <= zone.x1 + m && e.y >= zone.y0 - m && e.y <= zone.y1 + m;
  const neufs = new Set<string>();
  for (const c of etat.creatures.values()) if (c.hp > 0 && dedans(c) && !reg.a(cleCreature(c.type))) neufs.add(cleCreature(c.type));
  for (const hu of etat.humans.values()) if (hu.hp > 0 && dedans(hu) && !reg.a(cleHumain(hu.type))) neufs.add(cleHumain(hu.type));
  for (const o of etat.organs.values()) if (dedans(o) && ((MERVEILLES as string[]).includes(o.type) || (ORGANES_VOLANTS as string[]).includes(o.type)) && !reg.a(cleOrgane(o.type))) neufs.add(cleOrgane(o.type));
  if (neufs.size === 0) return [];
  reg.noterTous(neufs);
  return Array.from(neufs);
}

/** Fiche d'une unité ou d'un organe quelconque du Codex (les organes ordinaires comptent dans le groupe Merveilles par défaut : seuls les portraits s'en servent). */
export function fichePour(type: TypeFiche, id: string): FicheBestiaire {
  if (type === 'creature') { const i = id as CreatureId; return { cle: cleCreature(id), type, id, nom: CREATURES[i].name, groupe: groupeCreature(i), milieu: milieuCreature(i) }; }
  if (type === 'humain') { const i = id as HumanId; return { cle: cleHumain(id), type, id, nom: HUMANS[i].name, groupe: groupeHumain(i), milieu: milieuHumain(i) }; }
  const o = id as OrganId;
  return { cle: cleOrgane(id), type, id, nom: ORGANS[o].name, groupe: ORGANES_VOLANTS.includes(o) ? 'volants' : 'merveilles', milieu: milieuOrgane(o) };
}

/** Nom écrit sous une vignette : le vrai nom une fois rencontré, sinon « ??? ». */
export function nomVignette(f: FicheBestiaire, vu: boolean): string { return vu ? f.nom : '???'; }
