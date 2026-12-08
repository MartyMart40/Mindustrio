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

export function fmt(n: number): string {
  const v = Math.floor(n + 1e-6);
  if (v >= 100000) return Math.floor(v / 1000) + ' k';
  return String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

export function fmtTime(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60), r = s % 60;
  return m + ':' + (r < 10 ? '0' : '') + r;
}

export function fmtDuration(sec: number): string {
  const s = Math.floor(sec);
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
