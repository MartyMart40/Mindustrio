/** Petits utilitaires DOM, sans bibliothèque. */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K, cls?: string, text?: string, parent?: HTMLElement,
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  if (parent) parent.appendChild(e);
  return e;
}

export function setText(e: HTMLElement, text: string): void {
  if (e.textContent !== text) e.textContent = text;
}

export function setClass(e: HTMLElement, cls: string, on: boolean): void {
  if (e.classList.contains(cls) !== on) e.classList.toggle(cls, on);
}

/** Nombre fini, jamais NaN ni Infinity à l'écran : une valeur non finie devient 0. */
function fini(n: number): number { return Number.isFinite(n) ? n : 0; }

/** Sépare les milliers par une espace : 2500 devient « 2 500 ». */
function milliers(entier: string): string { return entier.replace(/\B(?=(\d{3})+(?!\d))/g, ' '); }

/** Entier complet groupé par milliers, sans abréviation : 12 345 678. */
export function fmtExact(n: number): string { return milliers(String(Math.max(0, Math.round(fini(n))))); }

export function fmt(n: number): string {
  const v = Math.floor(fini(n) + 1e-6);
  if (v >= 100000) return Math.floor(v / 1000) + ' k';
  return milliers(String(v));
}

/** Nombre court à la française : 0,05 ; 1,5 ; 12 ; 2 500. Virgule décimale, zéros inutiles retirés. */
export function num(n: number, digits = 2): string {
  const d = Math.max(0, Math.min(6, Math.floor(digits)));
  const v = fini(n);
  const t = Math.abs(v) >= 1e15 ? BigInt(Math.round(v)).toString() : (Math.round(v * Math.pow(10, d)) / Math.pow(10, d)).toFixed(d);
  const [e, f = ''] = t.replace('-', '').split('.');
  const dec = f.replace(/0+$/, '');
  const txt = milliers(e) + (dec ? ',' + dec : '');
  return txt === '0' || !t.startsWith('-') ? txt : '-' + txt;
}

/** Débit négatif : « -0,4 », ou « 0 » quand il est négligeable. */
export function neg(n: number, digits = 2): string {
  const t = num(n, digits);
  return t === '0' ? '0' : '-' + t;
}

export function fmtTime(sec: number): string {
  const s = Math.max(0, Math.ceil(fini(sec)));
  const m = Math.floor(s / 60), r = s % 60;
  return m + ':' + (r < 10 ? '0' : '') + r;
}

export function fmtDuration(sec: number): string {
  const s = Math.max(0, Math.floor(fini(sec)));
  const hh = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  return (hh ? hh + ' h ' : '') + m + ' min ' + (r < 10 ? '0' : '') + r + ' s';
}

const VENTS = ['l’est', 'le sud-est', 'le sud', 'le sud-ouest', 'l’ouest', 'le nord-ouest', 'le nord', 'le nord-est'];
const VENTS_COURT = ['est', 'sud-est', 'sud', 'sud-ouest', 'ouest', 'nord-ouest', 'nord', 'nord-est'];
/** Nom de la direction pour un angle en radians (x vers l'est, y vers le sud). */
export function compass(dir: number, court = false): string {
  const i = ((Math.round(dir / (Math.PI / 4)) % 8) + 8) % 8;
  return court ? VENTS_COURT[i] : VENTS[i];
}

/**
 * Pluriel d'un nom d'unité : « Soldat » donne « Soldats », mais « Barge de débarquement » donne
 * « Barges de débarquement » (seul le premier mot prend le s).
 */
export function pluriel(name: string, n: number): string {
  if (n <= 1) return name;
  const i = name.indexOf(' ');
  const first = i < 0 ? name : name.slice(0, i), rest = i < 0 ? '' : name.slice(i);
  return (/[sxz]$/.test(first) ? first : first + 's') + rest;
}
