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
  tempeteVent: 1, ruche: 1, comete: 1, eclipse: 1, chute: 1, impact: 1, debarque: 1, zepSiffle: 2, libelluleBourdon: 2,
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
