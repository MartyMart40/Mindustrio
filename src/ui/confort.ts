/**
 * Préférences de confort du joueur : un seul endroit, section « Confort » du Menu.
 * Valeurs gardées dans localStorage (clés voracine.confort.*), toujours dans un try.
 * Les valeurs par défaut dépendent du pointeur : doigt (pointer: coarse) ou souris.
 */
import { h } from './dom';
import { echelleTexte, echelleCanvas, setEchelleCanvas } from './texte';
import { normMode } from '../render/couleurs';
import { DEF_TEINTES, TEINTES, normTeinte, setTeinte } from '../render/teintes';
import { DEF_STYLES, STYLES, normStyle } from '../render/style';
import { DEF_FORMES, DEF_MOTIFS, FORMES, MOTIFS, texteVerrou } from '../render/cosmetiques';
import type { DefCosmetique } from '../render/cosmetiques';
import { lireMemoire } from './hautsFaits';
import type { Memoire } from './hautsFaits';

export interface PrefChoice {
  value: string; label: string;
  /** couleur d'une pastille d'aperçu devant le libellé */
  swatch?: string;
  /** cosmétique à débloquer : le choix est grisé avec « Débloqué par : ... » tant que son haut fait manque */
  cosmetique?: DefCosmetique<string>;
}
export interface PrefDef {
  key: string;
  label: string;
  choices: PrefChoice[];
  /** valeur par défaut au doigt */
  defTouch: string;
  /** valeur par défaut à la souris */
  defMouse: string;
}

const PREFIX = 'voracine.confort.';

/** Les préférences. Chaque spec de jouabilité y ajoute ses lignes. */
export const PREFS: PrefDef[] = [
  {
    key: 'qualite', label: 'Qualité graphique',
    choices: [{ value: 'auto', label: 'Auto' }, { value: 'haute', label: 'Haute' }, { value: 'moyenne', label: 'Moyenne' }, { value: 'basse', label: 'Basse' }],
    defTouch: 'auto', defMouse: 'auto',
  },
  {
    key: 'effets', label: 'Effets',
    choices: [{ value: 'complets', label: 'Complets' }, { value: 'reduits', label: 'Réduits' }],
    defTouch: 'complets', defMouse: 'complets',
  },
  {
    key: 'interface', label: 'Interface (touche I)',
    choices: [{ value: 'complete', label: 'Complète' }, { value: 'repliee', label: 'Repliée' }],
    defTouch: 'complete', defMouse: 'complete',
  },
  {
    key: 'jourNuit', label: 'Jour et nuit',
    choices: [{ value: 'oui', label: 'Oui' }, { value: 'non', label: 'Non' }],
    defTouch: 'oui', defMouse: 'oui',
  },
  {
    key: 'messages', label: 'Messages',
    choices: [{ value: 'essentiels', label: 'Essentiels' }, { value: 'tous', label: 'Tous' }],
    defTouch: 'essentiels', defMouse: 'essentiels',
  },
  {
    key: 'pose', label: 'Pendant la pose',
    choices: [{ value: 'normal', label: 'Normal' }, { value: 'ralenti', label: 'Ralenti' }, { value: 'doux', label: 'Doux' }, { value: 'pause', label: 'Pause' }],
    defTouch: 'normal', defMouse: 'normal',
  },
  {
    key: 'assautLent', label: 'Revenir à x1 quand un assaut commence',
    choices: [{ value: 'oui', label: 'Oui' }, { value: 'non', label: 'Non' }],
    defTouch: 'oui', defMouse: 'non',
  },
  {
    key: 'doigt', label: 'Au doigt',
    choices: [{ value: 'direct', label: 'Direct' }, { value: 'confirmer', label: 'Confirmer' }],
    defTouch: 'direct', defMouse: 'direct',
  },
  {
    key: 'rapide', label: 'Barre rapide',
    choices: [{ value: 'oui', label: 'Oui' }, { value: 'non', label: 'Non' }],
    defTouch: 'oui', defMouse: 'non',
  },
  {
    key: 'zoomPose', label: 'Rapprocher la vue quand je prends un outil',
    choices: [{ value: 'oui', label: 'Oui' }, { value: 'non', label: 'Non' }],
    defTouch: 'oui', defMouse: 'non',
  },
  {
    key: 'secousses', label: 'Secousses d’écran',
    choices: [{ value: 'oui', label: 'Oui' }, { value: 'non', label: 'Non' }],
    defTouch: 'oui', defMouse: 'oui',
  },
  {
    key: 'chute', label: 'Cinématique d’arrivée',
    choices: [{ value: 'oui', label: 'Oui' }, { value: 'non', label: 'Non' }],
    defTouch: 'oui', defMouse: 'oui',
  },
  {
    key: 'suggSpawner', label: 'Proposer un spawner pour un gisement hors du tapis',
    choices: [{ value: 'oui', label: 'Oui' }, { value: 'non', label: 'Non' }],
    defTouch: 'oui', defMouse: 'non',
  },
  {
    key: 'couleurs', label: 'Couleurs',
    choices: [{ value: 'normales', label: 'Normales' }, { value: 'daltonisme', label: 'Daltonisme (rouge-vert)' }, { value: 'contraste', label: 'Contraste élevé' }],
    defTouch: 'normales', defMouse: 'normales',
  },
  {
    key: 'style', label: 'Style',
    choices: STYLES.map((t) => ({ value: t, label: DEF_STYLES[t].label, swatch: DEF_STYLES[t].pastille })),
    defTouch: 'classique', defMouse: 'classique',
  },
  {
    key: 'teinte', label: 'Apparence de la colonie',
    choices: TEINTES.map((t) => ({ value: t, label: DEF_TEINTES[t].label, swatch: DEF_TEINTES[t].pastille })),
    defTouch: 'magenta', defMouse: 'magenta',
  },
  {
    key: 'cerveauForme', label: 'Forme du cerveau',
    choices: FORMES.map((f) => ({ value: f, label: DEF_FORMES[f].label, swatch: DEF_FORMES[f].pastille, cosmetique: DEF_FORMES[f] })),
    defTouch: 'classique', defMouse: 'classique',
  },
  {
    key: 'tentaculeMotif', label: 'Motif des tentacules',
    choices: MOTIFS.map((m) => ({ value: m, label: DEF_MOTIFS[m].label, swatch: DEF_MOTIFS[m].pastille, cosmetique: DEF_MOTIFS[m] })),
    defTouch: 'classique', defMouse: 'classique',
  },
  {
    key: 'texte', label: 'Taille du texte',
    choices: [{ value: 'normale', label: 'Normale' }, { value: 'grande', label: 'Grande' }, { value: 'tres-grande', label: 'Très grande' }],
    defTouch: 'normale', defMouse: 'normale',
  },
  {
    key: 'autoRemplace', label: 'Remplacer seul les organes détruits',
    choices: [{ value: 'non', label: 'Non' }, { value: 'oui', label: 'Oui' }],
    defTouch: 'oui', defMouse: 'non',
  },
];

/** Vrai si le pointeur principal est le doigt. */
export function isCoarse(): boolean {
  try { return typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches; } catch { return false; }
}

/** Vrai si le système demande moins d'animations (prefers-reduced-motion). */
export function mouvementReduit(): boolean {
  try { return typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; }
}

/** Valeurs par défaut quand le système demande moins de mouvement : Effets réduits, sans secousses d'écran. */
export const DEFAUT_MOUVEMENT_REDUIT: Readonly<Record<string, string>> = { effets: 'reduits', secousses: 'non' };

/** Vrai si le système demande plus de contraste (prefers-contrast: more) ou impose ses couleurs (forced-colors). */
export function contrasteDemande(): boolean {
  try {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-contrast: more)').matches || window.matchMedia('(forced-colors: active)').matches;
  } catch { return false; }
}

/** Valeurs par défaut quand le système demande plus de contraste : couleurs en « Contraste élevé ». */
export const DEFAUT_CONTRASTE: Readonly<Record<string, string>> = { couleurs: 'contraste' };

/** Ce que le système demande, pour choisir les valeurs par défaut (passé en paramètre pour tester sans navigateur). */
export interface ContexteSysteme { coarse: boolean; reduit: boolean; contraste: boolean }
export const contexteSysteme = (): ContexteSysteme => ({ coarse: isCoarse(), reduit: mouvementReduit(), contraste: contrasteDemande() });

/** Valeur par défaut d'une préférence selon le système : jamais écrite dans le stockage tant que le joueur ne choisit pas. */
export function defautPour(key: string, ctx: ContexteSysteme): string {
  const d = PREFS.find((p) => p.key === key);
  if (!d) return '';
  if (ctx.reduit && DEFAUT_MOUVEMENT_REDUIT[key] !== undefined) return DEFAUT_MOUVEMENT_REDUIT[key];
  if (ctx.contraste && DEFAUT_CONTRASTE[key] !== undefined) return DEFAUT_CONTRASTE[key];
  return ctx.coarse ? d.defTouch : d.defMouse;
}

export function defaultPref(key: string, coarse = isCoarse(), reduit = mouvementReduit(), contraste = contrasteDemande()): string {
  return defautPour(key, { coarse, reduit, contraste });
}

type StockageLecture = Pick<Storage, 'getItem'> | null | undefined;
type StockageEcriture = Pick<Storage, 'setItem'> | null | undefined;

/** Lit une préférence dans un stockage : valeur enregistrée si elle est un choix connu, sinon le défaut du système. */
export function lireChoix(st: StockageLecture, key: string, ctx: ContexteSysteme): string {
  const d = PREFS.find((p) => p.key === key);
  try {
    const v = st ? st.getItem(PREFIX + key) : null;
    if (v !== null && (!d || d.choices.some((c) => c.value === v))) return v;
  } catch { /* stockage indisponible */ }
  return defautPour(key, ctx);
}

/** Écrit une préférence (clé voracine.confort.*). Renvoie faux si le stockage refuse ou si la clé ou le choix est inconnu. */
export function ecrireChoix(st: StockageEcriture, key: string, value: string): boolean {
  const d = PREFS.find((p) => p.key === key);
  if (!d || !d.choices.some((c) => c.value === value)) return false;
  try { if (!st) return false; st.setItem(PREFIX + key, value); return true; } catch { return false; }
}

/**
 * Lecture du stockage mémorisée un instant : la boucle de rendu lit une dizaine de préférences par image, et chaque
 * lecture (stockage, recherche du choix, requête média pour le défaut) coûtait plus cher que ce qu'elle décide.
 * Une écriture (setPref, autre onglet) ou un changement du Menu vide la mémoire ; sinon elle expire en 400 ms.
 */
const memoPrefs = new Map<string, { v: string; t: number }>();
const TTL_PREF = 400;
const horloge = (): number => (typeof performance !== 'undefined' ? performance.now() : Date.now());
try {
  window.addEventListener('voracine-confort', () => memoPrefs.clear());
  window.addEventListener('storage', () => memoPrefs.clear());
} catch { /* sans fenêtre */ }

export function getPref(key: string): string {
  const now = horloge();
  const m = memoPrefs.get(key);
  if (m !== undefined && now - m.t < TTL_PREF && now >= m.t) return m.v;
  const v = lirePref(key);
  memoPrefs.set(key, { v, t: now });
  return v;
}

function lirePref(key: string): string {
  let st: Storage | null = null;
  try { st = window.localStorage; } catch { st = null; }
  return lireChoix(st, key, contexteSysteme());
}

export function setPref(key: string, value: string): void {
  memoPrefs.clear();
  try { window.localStorage.setItem(PREFIX + key, value); } catch { /* stockage indisponible */ }
}

/** Applique la taille du texte : variable CSS sur la racine du document et facteur du canvas. */
export function appliquerTexte(): void {
  const v = getPref('texte');
  setEchelleCanvas(echelleCanvas(v));
  try { document.documentElement.style.setProperty('--ts', String(echelleTexte(v))); } catch { /* sans document */ }
}
appliquerTexte();
try { window.addEventListener('voracine-confort', appliquerTexte); } catch { /* sans fenêtre */ }

/** Applique l'apparence de la colonie (teinte, selon le mode de couleurs). Vrai si elle a changé. */
export function appliquerTeinte(): boolean {
  return setTeinte(normTeinte(getPref('teinte')), normMode(getPref('couleurs')), normStyle(getPref('style')));
}
// au chargement ; ensuite c'est le renderer qui l'applique (et vide ses caches) quand la préférence change
appliquerTeinte();

const rafraichisseurs = new Set<() => void>();

/** Remet à jour les boutons du Menu (choix actifs, cosmétiques verrouillés ou non) : à appeler à l'ouverture du Menu. */
export function majConfort(): void { for (const f of rafraichisseurs) f(); }

/** Une ligne par préférence : libellé et boutons de choix de 44 px. */
export function buildConfort(parent: HTMLElement, onChange: (key: string, value: string) => void): HTMLElement {
  const box = h('div', 'vx-confort', undefined, parent);
  const refresh = (): void => {
    let mem: Memoire | null = null;
    for (const b of Array.from(box.querySelectorAll('button[data-k]')) as HTMLButtonElement[]) {
      const actif = getPref(b.dataset.k || '') === b.dataset.v;
      b.classList.toggle('vx-on', actif);
      b.setAttribute('aria-pressed', actif ? 'true' : 'false');
      const def = cosmetiques.get(b);
      if (def) {
        if (!mem) mem = lireMemoire();
        const t = texteVerrou(def, mem);
        b.disabled = t !== null;
        b.classList.toggle('vx-verrou', t !== null);
        const note = b.querySelector('.vx-verrou-note') as HTMLElement | null;
        if (note) { note.textContent = t ?? ''; note.hidden = t === null; }
      }
    }
  };
  const cosmetiques = new Map<HTMLElement, DefCosmetique<string>>();
  for (const p of PREFS) {
    const row = h('div', 'vx-confort-row', undefined, box);
    h('span', 'vx-confort-label', p.label, row);
    const grp = h('div', 'vx-confort-choices', undefined, row);
    grp.setAttribute('role', 'group');
    grp.setAttribute('aria-label', p.label);
    for (const c of p.choices) {
      const b = h('button', 'vx-btn vx-confort-btn', c.label, grp);
      if (c.swatch) {
        b.classList.add('vx-confort-teinte');
        const dot = h('span', 'vx-pastille');
        dot.style.background = c.swatch;
        b.insertBefore(dot, b.firstChild);
      }
      b.dataset.k = p.key; b.dataset.v = c.value;
      if (c.cosmetique && c.cosmetique.hautFait) {
        cosmetiques.set(b, c.cosmetique);
        b.classList.add('vx-confort-cosm');
        h('small', 'vx-verrou-note', '', b).hidden = true;
      }
      b.addEventListener('click', () => { if (b.disabled) return; setPref(p.key, c.value); refresh(); onChange(p.key, c.value); });
    }
  }
  refresh();
  const suivre = (): void => { if (box.isConnected) refresh(); else rafraichisseurs.delete(suivre); };
  rafraichisseurs.add(suivre);
  return box;
}
