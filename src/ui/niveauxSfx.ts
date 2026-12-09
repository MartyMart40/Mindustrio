/**
 * Niveaux et sécurité des bruitages : logique pure (aucun DOM, aucun WebAudio).
 * Enveloppe d'une couche (attaque et relâche sans clic), écrêtage doux de la sortie maîtresse,
 * coupure des sous-graves inaudibles, limite de sons simultanés par nom.
 */

/** niveau de départ et d'arrivée de toute enveloppe (-80 dB : inaudible, jamais zéro pour la rampe exponentielle) */
export const PLANCHER = 0.0001;
/** attaque minimale (s) : en dessous, le saut de niveau s'entend comme un clic */
export const ATTAQUE_MIN = 0.002;

export interface Enveloppe {
  /** durée de la montée (s) */
  attaque: number;
  /** niveau atteint à la fin de la montée */
  pic: number;
  /** niveau de départ et d'arrivée */
  plancher: number;
}

/** Paramètres de l'enveloppe d'une couche de durée `dur` : montée d'au moins ATTAQUE_MIN, sans dépasser 45 % du son. */
export function enveloppeSfx(dur: number, vol: number, attaque: number): Enveloppe {
  const d = Number.isFinite(dur) && dur > 0 ? dur : ATTAQUE_MIN * 2;
  const a = Math.max(ATTAQUE_MIN, Math.min(Number.isFinite(attaque) ? attaque : ATTAQUE_MIN, d * 0.45));
  const pic = Math.max(PLANCHER * 2, Number.isFinite(vol) ? vol : 0);
  return { attaque: a, pic, plancher: PLANCHER };
}

/** Fréquence (Hz) sous laquelle les bruitages sont coupés : aucun haut-parleur ne les rend, ils ne font que charger le compresseur. */
export const COUPE_GRAVE_HZ = 30;

/** Seuil (0..1) sous lequel l'écrêtage doux laisse le signal intact. */
export const SEUIL_ECRETAGE = 0.8;

/**
 * Écrêtage doux : identité jusqu'à SEUIL_ECRETAGE, puis un coude (tangente hyperbolique) qui tend vers 1 sans l'atteindre.
 * Impaire, croissante, dérivable en SEUIL_ECRETAGE.
 */
export function ecreteDoux(x: number): number {
  if (!Number.isFinite(x)) return 0;
  const a = Math.abs(x);
  if (a <= SEUIL_ECRETAGE) return x;
  const marge = 1 - SEUIL_ECRETAGE;
  const y = SEUIL_ECRETAGE + marge * Math.tanh((a - SEUIL_ECRETAGE) / marge);
  return x < 0 ? -y : y;
}

/** Table de l'écrêtage pour un WaveShaperNode (entrée de -1 à 1, `n` points, impair pour que 0 reste 0). */
export function courbeEcretage(n = 2049): Float32Array<ArrayBuffer> {
  const m = n % 2 === 0 ? n + 1 : n;
  const c = new Float32Array(new ArrayBuffer(m * 4));
  for (let i = 0; i < m; i++) c[i] = ecreteDoux((i / (m - 1)) * 2 - 1);
  return c;
}

/** Nombre de sons du même nom qui peuvent sonner ensemble (3 si absent) : les sons longs et rares ne se superposent pas. */
export const MAX_PAR_SON: Readonly<Record<string, number>> = {
  assaut: 1, repousse: 1, alerte: 1, defaite: 1, essaim: 1, conquete: 1, stade: 1, forteresse: 1, bastion: 1, famine: 1, croissance: 1,
  mega: 1, serpent: 1, rugissement: 2, krakenGronde: 1, boss: 1, bossChute: 1, arbre: 1, archeEnvol: 1, archeAiles: 1,
  tempeteVent: 1, ruche: 1, comete: 1, eclipse: 1, chute: 1, impact: 1, debarque: 1, zepSiffle: 2, rouleauSifflet: 1, gyroAlerte: 1, gyroRafale: 1, gyroRotor: 1, moissonScie: 1, moissonCoupe: 2, moissonSurchauffe: 1, phareBourdon: 1, phareExtinction: 1, phareLanterne: 2, pompePlante: 1, pompeAspire: 1, pompeRend: 2, regieRepli: 1, regieAntenne: 2, arriveRouleau: 1, arriveGyro: 1, arriveMoisson: 1, arrivePhare: 1, arrivePompe: 1, arriveRegie: 1, arrivePortique: 1, portiqueBip: 1, portiqueImpact: 2, arriveExcav: 1, excavCreuse: 1, excavBourrage: 1, phareFaisceau: 1, libelluleBourdon: 2,
  // noctules : un seul cri de réveil et un seul froissement à la fois, deux petits cris d’éblouissement, une éclosion
  noctuleReveil: 1, noctuleAiles: 1, noctuleEbloui: 2, noctuleEclot: 1,
  // brouilleur : un seul grésillement à la fois
  brouille: 1,
  // fanaux : une note d'allumage et un souffle d'extinction à la fois (deux fanaux au plus, qui s'allument ensemble au crépuscule)
  fanalAllume: 1, fanalEteint: 1,
};
export const MAX_PAR_SON_DEFAUT = 3;

export function maxParSon(nom: string): number { return MAX_PAR_SON[nom] ?? MAX_PAR_SON_DEFAUT; }

/**
 * Compte les instances vivantes de chaque son (un son compte jusqu'à sa vraie fin, queue comprise).
 * Les temps sont en millisecondes. Valable même pour les sons prioritaires : deux fois le même grondement
 * ne sert à rien.
 */
export class LimiteurParSon {
  private fins = new Map<string, number[]>();
  constructor(private max: (nom: string) => number = maxParSon) {}

  private purge(nom: string, now: number): number[] {
    const l = this.fins.get(nom) ?? [];
    let k = 0;
    for (let i = 0; i < l.length; i++) if (l[i] > now) l[k++] = l[i];
    l.length = k;
    if (!this.fins.has(nom)) this.fins.set(nom, l);
    return l;
  }

  vivants(nom: string, now: number): number { return this.purge(nom, now).length; }

  libre(nom: string, now: number): boolean { return this.purge(nom, now).length < this.max(nom); }

  occuper(nom: string, finMs: number): void { this.purge(nom, -Infinity).push(finMs); }

  reset(): void { this.fins.clear(); }
}

/* ---------- anti-rafale des sons joués hors file ---------- */

/** Règle d'un son : au plus `max` départs dans une fenêtre de `fenetreMs`, et au moins `ecartMs` entre deux départs. */
export interface RegleRafale { max: number; fenetreMs: number; ecartMs: number }

/** Sons d'ambiance déclenchés directement (hors file et hors groupes) : sans cette règle, une rafale d'événements les empilerait. */
export const REGLES_RAFALE: Readonly<Record<string, RegleRafale>> = {
  vapeur: { max: 3, fenetreMs: 4000, ecartMs: 400 },
  eclatCristal: { max: 3, fenetreMs: 3000, ecartMs: 250 },
  bombeLave: { max: 2, fenetreMs: 3000, ecartMs: 500 },
  tonnerre: { max: 2, fenetreMs: 4000, ecartMs: 600 },
};
export const REGLE_RAFALE_DEFAUT: RegleRafale = { max: 4, fenetreMs: 2000, ecartMs: 100 };

/**
 * Anti-rafale par nom : `permet` accepte un départ (et le note) seulement si l'écart minimal et le quota de la
 * fenêtre glissante sont respectés. Les temps sont en millisecondes ; une horloge qui recule est ignorée sans planter.
 */
export class AntiRafale {
  private departs = new Map<string, number[]>();
  constructor(private regle: (nom: string) => RegleRafale = (n) => REGLES_RAFALE[n] ?? REGLE_RAFALE_DEFAUT) {}

  permet(nom: string, now: number): boolean {
    const r = this.regle(nom);
    let l = this.departs.get(nom);
    if (!l) { l = []; this.departs.set(nom, l); }
    let k = 0;
    for (let i = 0; i < l.length; i++) if (l[i] <= now && now - l[i] < r.fenetreMs) l[k++] = l[i];
    l.length = k;
    if (l.length >= r.max) return false;
    if (l.length && now - l[l.length - 1] < r.ecartMs) return false;
    l.push(now);
    return true;
  }

  reset(): void { this.departs.clear(); }
}
