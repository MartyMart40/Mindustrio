/** Vibrations tactiles légères : jamais d'exception, jamais plus d'une fois toutes les 80 ms. */
const VIBRE_KEY = 'voracine.vibre';
const MIN_GAP_MS = 80;

let actif = true;
try { actif = window.localStorage.getItem(VIBRE_KEY) !== '0'; } catch { actif = true; }
let arme = false;
let dernier = -1e9;

/** Vrai si l'appareil sait vibrer (absent sur ordinateur et sur iPhone). */
export function peutVibrer(): boolean {
  try { return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function'; } catch { return false; }
}

export function getVibrations(): boolean { return actif; }

export function setVibrations(on: boolean): void {
  actif = on;
  try { window.localStorage.setItem(VIBRE_KEY, on ? '1' : '0'); } catch { /* stockage indisponible */ }
  if (!on) { try { navigator.vibrate(0); } catch { /* rien */ } }
}

/** À appeler au premier geste du joueur : avant, aucune vibration n'est émise. */
export function armeVibrations(): void { arme = true; }

export function vibre(motif: number | number[]): void {
  if (!actif || !arme || !peutVibrer()) return;
  try {
    const now = performance.now();
    if (now - dernier < MIN_GAP_MS) return;
    dernier = now;
    navigator.vibrate(motif);
  } catch { /* une vibration ratée ne doit jamais gêner le jeu */ }
}
