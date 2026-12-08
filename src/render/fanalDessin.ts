/**
 * Fanal (voir sim/fanal.ts) : une excroissance bioluminescente vue de dessus, posée sur le tapis. Un collier de sépales de chair autour d'un
 * bulbe translucide. Le jour : bulbe pâle, éteint. La nuit, allumé : le cœur du bulbe luit en vert doré et pulse, avec un halo ;
 * en recharge (touché fort) : bulbe terne, cœur à peine braisé, sépales rabattus.
 *
 * Styles (style.ts) : Classique (bulbe laiteux, halo doux), Néon (contour vert acide, halo additif), Encre (aplats, contours épais, rayons
 * hachurés à la place du halo). Qualité : sans `detail` (qualité Basse), ni halo ni reflets. Effets réduits (t = 0) : pulsation figée.
 * Pas de lutin : le renderer le dessine en direct (il y en a deux au plus). Pas de hasard : tout vient du temps et de l'état.
 */
import { styleCourant } from './style';
import { teinter as tc } from './teintes';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const ENCRE = '#170a18';

/** Ce que le dessin lit du fanal. `allume` : intensité de la lueur (0 : éteint ou de jour, 1 : plein feu) ; `recharge` : éteint, touché fort ; `detail` : faux en qualité Basse. */
export interface EtatFanal { allume?: number; recharge?: boolean; detail?: boolean; seed?: number }

/** Pulsation lente de la lueur (0,72 à 1) ; figée à 0,86 sans animation (t = 0). */
export function pulsationFanal(t: number, seed = 0): number {
  return t === 0 ? 0.86 : 0.86 + 0.14 * Math.sin(t * 2.4 + seed * 1.9);
}

/** Dessine le fanal centré en (x, y), `u` pixels par tuile ; `t` secondes (0 : image fixe). */
export function dessinerFanal(g: Ctx, x: number, y: number, u: number, t: number, col: string, etat?: EtatFanal): void {
  const st = styleCourant();
  const neon = st === 'neon', encre = st === 'encre';
  const detail = etat?.detail !== false;
  const k = Math.max(0, Math.min(1, etat?.allume ?? 0));
  const recharge = etat?.recharge === true;
  const p = k > 0 ? pulsationFanal(t, etat?.seed ?? 0) : 1;
  const lum = k * p;
  const bord = encre ? ENCRE : neon ? tc('#b8ffa8') : ENCRE;
  // la lueur : vert acide au plus fort, doré vers le cœur
  const vert = '#8dff8a', or = '#ffe27a';
  g.save();
  g.lineJoin = 'round'; g.lineCap = 'round';

  // halo : Néon en permanence quand allumé, Classique doux, Encre aucun (des rayons à la place)
  if (lum > 0.02 && detail && !encre) {
    const r = (0.95 + 0.15 * lum) * u;
    const gr = g.createRadialGradient(x, y, 0.1 * u, x, y, r);
    gr.addColorStop(0, 'rgba(190,255,150,' + (0.5 * lum * (neon ? 1.2 : 1)).toFixed(3) + ')');
    gr.addColorStop(0.5, 'rgba(120,255,140,' + (0.18 * lum * (neon ? 1.4 : 1)).toFixed(3) + ')');
    gr.addColorStop(1, 'rgba(120,255,140,0)');
    g.fillStyle = gr;
    g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
  }

  // ombre au sol
  g.fillStyle = 'rgba(8,4,12,0.26)';
  g.beginPath(); g.ellipse(x + 0.03 * u, y + 0.3 * u, 0.34 * u, 0.07 * u, 0, 0, TAU); g.fill();

  // sépales : huit pétales de chair autour du bulbe, rabattus pendant la recharge
  const sep = recharge ? 0.42 : 0.5;
  g.lineWidth = (encre ? 0.05 : 0.035) * u; g.strokeStyle = bord;
  for (let i = 0; i < 8; i++) {
    const a = (i * TAU) / 8 + 0.2;
    const c = Math.cos(a), s = Math.sin(a);
    g.fillStyle = i % 2 === 0 ? col : tc('#7aa87c');
    g.beginPath();
    g.moveTo(x + c * 0.2 * u, y + s * 0.2 * u);
    g.quadraticCurveTo(x + (c * 0.38 - s * 0.14) * u, y + (s * 0.38 + c * 0.14) * u, x + c * sep * u, y + s * sep * u);
    g.quadraticCurveTo(x + (c * 0.38 + s * 0.14) * u, y + (s * 0.38 - c * 0.14) * u, x + c * 0.2 * u, y + s * 0.2 * u);
    g.fill(); g.stroke();
  }

  // bulbe : pâle le jour ; teinté de vert à mesure que la lueur monte
  const pale = recharge ? '#aeb8a4' : '#e6efdc';
  g.fillStyle = lum > 0.02 ? (encre ? '#d8f0a0' : neon ? 'rgba(30,70,40,0.9)' : tc('#cfe9b6')) : (neon ? 'rgba(40,52,48,0.9)' : pale);
  g.strokeStyle = lum > 0.02 && neon ? tc('#b8ffa8') : bord;
  g.lineWidth = (encre ? 0.055 : 0.04) * u;
  g.beginPath(); g.arc(x, y, 0.22 * u, 0, TAU); g.fill(); g.stroke();

  // cœur : la source de la lueur (jour : un noyau laiteux ; recharge : une braise terne)
  if (lum > 0.02) {
    g.fillStyle = encre ? '#ffd23a' : vert;
    g.beginPath(); g.arc(x, y, (0.14 + 0.03 * lum) * u, 0, TAU); g.fill();
    g.fillStyle = or;
    g.globalAlpha = 0.5 + 0.5 * lum;
    g.beginPath(); g.arc(x - 0.01 * u, y - 0.01 * u, 0.08 * u, 0, TAU); g.fill();
    g.globalAlpha = 1;
    g.fillStyle = '#fffbe0';
    g.beginPath(); g.arc(x - 0.025 * u, y - 0.03 * u, 0.03 * u, 0, TAU); g.fill();
    if (encre) {
      // Encre : des rayons hachurés à la place du halo
      g.strokeStyle = ENCRE; g.lineWidth = 0.03 * u;
      for (let i = 0; i < 10; i++) {
        const a = (i * TAU) / 10 + 0.1, c = Math.cos(a), s = Math.sin(a);
        g.beginPath(); g.moveTo(x + c * 0.58 * u, y + s * 0.58 * u); g.lineTo(x + c * (0.64 + 0.06 * lum) * u, y + s * (0.64 + 0.06 * lum) * u); g.stroke();
      }
    }
  } else {
    g.fillStyle = recharge ? 'rgba(120,90,60,0.55)' : neon ? 'rgba(160,220,170,0.4)' : 'rgba(255,255,236,0.75)';
    g.beginPath(); g.arc(x, y, 0.09 * u, 0, TAU); g.fill();
  }
  // reflet du bulbe
  if (detail && !encre) {
    g.fillStyle = 'rgba(255,255,255,0.45)';
    g.beginPath(); g.ellipse(x - 0.08 * u, y - 0.09 * u, 0.05 * u, 0.03 * u, -0.6, 0, TAU); g.fill();
  }
  g.restore();
}
