/**
 * Feuille de papier du style Encre : une tuile (fond crème, grain chaud, quelques fibres) qui sert de motif
 * de 'multiply'. Elle est posée une seule fois sur chaque texture de sol à sa fabrication (terrain.ts) : le
 * papier ne coûte donc rien à l'image. Pas de post-traitement de l'image finie : relire le canevas coûte de
 * 10 à 50 ms sur une machine modeste, et même un simple remplissage par motif à chaque image se paie.
 */
const TAU = Math.PI * 2;

/** Tuile de papier de 64 pixels, graines fixes (même résultat à chaque appel), ou null sans DOM. */
export function tuilePapier(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const n = 64; // divise la taille d'un morceau de sol : le grain se raccorde d'un morceau à l'autre
  const c = document.createElement('canvas');
  c.width = n; c.height = n;
  const t = c.getContext('2d');
  if (!t) return null;
  t.fillStyle = '#fbf4de'; t.fillRect(0, 0, n, n);
  let s = 12345;
  const rnd = (): number => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  for (let i = 0; i < 115; i++) {
    const a = 0.06 + rnd() * 0.1;
    t.fillStyle = rnd() < 0.5 ? `rgba(120,92,52,${a})` : `rgba(255,252,238,${a * 1.4})`;
    const r = 0.7 + rnd() * 1.5;
    t.beginPath(); t.arc(rnd() * n, rnd() * n, r, 0, TAU); t.fill();
  }
  t.strokeStyle = 'rgba(130,100,60,0.08)'; t.lineWidth = 1;
  for (let i = 0; i < 8; i++) {
    const x = rnd() * n, y = rnd() * n, a = rnd() * TAU, l = 6 + rnd() * 10;
    t.beginPath(); t.moveTo(x, y); t.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); t.stroke();
  }
  return c;
}
