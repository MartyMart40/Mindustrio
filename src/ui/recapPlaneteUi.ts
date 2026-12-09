/**
 * Récapitulatif de planète : l'écran « Planète N conquise », montré à l'essaimage juste avant le voyage de la
 * comète. Chiffres de la planète, photo de la colonie prise à la conquête, record personnel, courbes de la
 * biomasse absorbée et des humains tués, frise des événements marquants, hauts faits gagnés. Deux boutons :
 * Partager (copie un résumé en texte) et Continuer (lance le voyage). Classes .vr-, styles dans recap.css.
 * Rien ici ne touche la simulation. En Effets réduits, les courbes sont posées d'un coup, sans tracé animé.
 */
import { gesteVerbe } from './geste';
import './recap.css';
import { h } from './dom';
import { boucleTab } from './focus';
import { montrerZoneCopie, partagerDepuisClic } from './partage';
import type { Style } from '../render/style';
import { compterAssauts, court, courbe, frise, resumeCourbeTexte, graduationsTemps, releveProche, resumeTexte, tempsCourt } from './recapPlanete';
import type { Journal, LigneFrise, Recap } from './recapPlanete';

export interface DonneesRecap {
  recap: Recap;
  journal: Journal;
  /** photo de la colonie (URL de données), ou null */
  photo: string | null;
  style: Style;
  contraste: boolean;
  reduit: boolean;
  /** teinte de la colonie */
  couleur: string;
}

export interface ActionsRecap {
  /** lance le voyage vers la planète suivante */
  continuer(): void;
}

const NS = 'http://www.w3.org/2000/svg';
function svg<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>, parent?: Element): SVGElementTagNameMap[K] {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, String(attrs[k]));
  if (parent) parent.appendChild(e);
  return e;
}

const milliers = (n: number): string => String(Math.max(0, Math.round(n))).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
const minutes = (s: number): string => { const m = Math.floor(s / 60), r = Math.floor(s % 60); return m + ' min ' + String(r).padStart(2, '0'); };

/** Hauteur d'une courbe et d'une ligne de frise (pixels). */
const H_COURBE = 96, H_LIGNE = 22;

export class EcranRecap {
  private root: HTMLElement;
  private layer: HTMLElement | null = null;
  private retracer: (() => void) | null = null;
  private onKey = (e: KeyboardEvent): void => {
    // le jeu ne reçoit aucune touche tant que l'écran est là (Espace relancerait le temps) ; Tab et Entrée gardent leur rôle
    if (!this.layer) return;
    e.stopPropagation();
    // fenêtre modale : Tab boucle entre Partager et Continuer, il ne passe pas à l'interface cachée derrière
    if (e.type === 'keydown' && e.key === 'Tab') boucleTab(e, this.layer);
  };
  private onResize = (): void => { if (this.retracer) this.retracer(); };

  constructor(root: HTMLElement) { this.root = root; }

  get ouvert(): boolean { return !!this.layer; }

  fermer(): void {
    window.removeEventListener('keydown', this.onKey, true);
    window.removeEventListener('keyup', this.onKey, true);
    window.removeEventListener('resize', this.onResize);
    if (this.layer) this.layer.remove();
    this.layer = null; this.retracer = null;
  }

  montrer(d: DonneesRecap, act: ActionsRecap): void {
    this.fermer();
    const r = d.recap;
    const layer = h('div', 'vr-layer vr-' + d.style + (d.contraste ? ' vr-contraste' : '') + (d.reduit ? ' vr-reduit' : ''), undefined, this.root);
    layer.style.setProperty('--vr-colonie', d.couleur);
    layer.setAttribute('role', 'dialog');
    layer.setAttribute('aria-modal', 'true');
    layer.setAttribute('aria-label', r.titre);
    const stop = (e: Event): void => { e.stopPropagation(); };
    for (const t of ['pointerdown', 'pointermove', 'pointerup', 'mousedown', 'touchstart', 'touchmove', 'contextmenu', 'wheel', 'click', 'dblclick']) layer.addEventListener(t, stop);
    this.layer = layer;
    const panneau = h('div', 'vr-panneau', undefined, layer);
    const corps = h('div', 'vr-corps', undefined, panneau);

    // ---- titre
    const tete = h('header', 'vr-tete', undefined, corps);
    h('p', 'vr-sur', 'Avant le départ de l’essaim', tete);
    h('h1', undefined, r.titre, tete);
    if (r.sousTitre) h('p', 'vr-biome', r.sousTitre, tete);

    // ---- photo et record, puis chiffres
    const haut = h('div', 'vr-haut', undefined, corps);
    const gauche = h('div', 'vr-gauche', undefined, haut);
    const fig = h('figure', 'vr-photo', undefined, gauche);
    if (d.photo) {
      const img = h('img', undefined, undefined, fig);
      img.alt = 'Photo de la colonie au moment de la conquête';
      img.src = d.photo;
      h('figcaption', undefined, 'La colonie, à la chute de la forteresse', fig);
    } else {
      h('div', 'vr-sans-photo', 'Pas de photo de cette conquête.', fig);
    }
    const rec = h('div', 'vr-record' + (r.record.nouveau ? ' vr-nouveau' : ''), undefined, gauche);
    const ico = svg('svg', { viewBox: '0 0 24 24', width: 26, height: 26, 'aria-hidden': 'true' }, rec);
    svg('path', { d: 'M12 2.5l2.9 6.2 6.6.8-4.9 4.6 1.3 6.6L12 17.4 6.1 20.7l1.3-6.6L2.5 9.5l6.6-.8z', fill: r.record.nouveau ? 'currentColor' : 'none', stroke: 'currentColor', 'stroke-width': 1.6, 'stroke-linejoin': 'round' }, ico);
    const rt = h('div', undefined, undefined, rec);
    h('b', undefined, r.record.titre, rt);
    h('span', undefined, r.record.detail, rt);

    const droite = h('div', 'vr-droite', undefined, haut);
    const grille = h('dl', 'vr-chiffres', undefined, droite);
    for (const c of r.chiffres) {
      const box = h('div', undefined, undefined, grille);
      h('dt', undefined, c.k, box);
      h('dd', undefined, c.v, box);
    }
    if (r.dureeTotale - r.duree >= 60) h('p', 'vr-note', 'Tu es resté ' + minutes(r.dureeTotale - r.duree) + ' de plus sur la planète après la conquête.', droite);
    const hf = h('div', 'vr-faits', undefined, droite);
    h('h2', undefined, 'Hauts faits gagnés ici', hf);
    if (r.faits.length) { const ul = h('ul', undefined, undefined, hf); for (const f of r.faits) h('li', undefined, f, ul); }
    else h('p', 'vr-note', 'Aucun nouveau haut fait sur cette planète.', hf);

    // ---- courbes et frise (même axe du temps)
    const sec = h('section', 'vr-temps', undefined, corps);
    h('h2', undefined, 'Au fil du temps', sec);
    const zone = h('div', 'vr-zone', undefined, sec);
    const lecture = h('p', 'vr-lecture', undefined, sec);
    lecture.setAttribute('aria-live', 'polite');
    const defaut = 'Survole ou ' + gesteVerbe() + ' les courbes pour lire un instant précis.';
    lecture.textContent = defaut;

    const j = d.journal;
    const duree = Math.max(60, r.dureeTotale, j.pts.length >= 3 ? j.pts[j.pts.length - 3] : 0);
    let lignes: LigneFrise[] = [];
    let plot = { x: 0, w: 1 };
    const tracer = (): void => {
      zone.textContent = '';
      const W = Math.max(240, zone.clientWidth);
      const marge = W < 520 ? 62 : 76, droiteM = 14;
      const pw = W - marge - droiteM;
      plot = { x: marge, w: pw };
      const grads = graduationsTemps(duree, W < 520 ? 4 : 6);
      const filtres = (s: SVGSVGElement, id: string): void => {
        if (d.style !== 'encre') return;
        // tracé à la plume : le trait tremble légèrement, comme sur le papier, et l'aire est hachurée
        const defs = svg('defs', {}, s);
        const f = svg('filter', { id, x: '-5%', y: '-20%', width: '110%', height: '140%' }, defs);
        svg('feTurbulence', { type: 'fractalNoise', baseFrequency: '0.035 0.09', numOctaves: 2, seed: 7, result: 'n' }, f);
        svg('feDisplacementMap', { in: 'SourceGraphic', in2: 'n', scale: 3.2, xChannelSelector: 'R', yChannelSelector: 'G' }, f);
        const p = svg('pattern', { id: id + '-h', width: 6, height: 6, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(38)' }, defs);
        svg('line', { x1: 0, y1: 0, x2: 0, y2: 6, class: 'vr-hachure' }, p);
      };
      const graphe = (col: 1 | 2, titre: string, cls: string, dernier: boolean): void => {
        const c = courbe(j.pts, col, duree, pw, H_COURBE);
        const bloc = h('div', 'vr-graphe ' + cls, undefined, zone);
        const t = h('div', 'vr-graphe-titre', undefined, bloc);
        t.style.paddingLeft = marge + 'px';
        t.style.paddingRight = droiteM + 'px';
        h('i', undefined, undefined, t);
        h('span', undefined, titre, t);
        h('b', undefined, milliers(c.fin), t);
        const hh = H_COURBE + 10 + (dernier ? 20 : 4);
        const s = svg('svg', { width: W, height: hh, viewBox: `0 0 ${W} ${hh}`, role: 'img', 'aria-label': col === 1 ? resumeCourbeTexte(titre, j.pts, j.evts) : titre + ' au fil du temps : ' + milliers(c.fin) + ' à la fin.' }, bloc);
        filtres(s, 'vr-plume-' + col);
        const g = svg('g', { transform: `translate(${marge},8)` }, s);
        for (const k of [0, 0.5, 1]) {
          const y = H_COURBE - k * H_COURBE;
          svg('line', { x1: 0, y1: y, x2: pw, y2: y, class: k === 0 ? 'vr-axe' : 'vr-grille' }, g);
          const tx = svg('text', { x: -8, y: y + 3.5, 'text-anchor': 'end', class: 'vr-grad' }, g);
          tx.textContent = court(c.max * k);
        }
        for (const tt of grads) {
          const x = (tt / duree) * pw;
          svg('line', { x1: x, y1: 0, x2: x, y2: H_COURBE, class: 'vr-grille' }, g);
          if (dernier) { const tx = svg('text', { x, y: H_COURBE + 15, 'text-anchor': 'middle', class: 'vr-grad' }, g); tx.textContent = tempsCourt(tt); }
        }
        if (c.xy.length >= 4) {
          let dl = '';
          for (let i = 0; i < c.xy.length; i += 2) dl += (i ? 'L' : 'M') + c.xy[i] + ' ' + c.xy[i + 1];
          const aire = dl + 'L' + c.xy[c.xy.length - 2] + ' ' + H_COURBE + 'L' + c.xy[0] + ' ' + H_COURBE + 'Z';
          const a = svg('path', { d: aire, class: 'vr-aire' }, g);
          if (d.style === 'encre') a.setAttribute('style', `fill: url(#vr-plume-${col}-h)`);
          const tr = svg('path', { d: dl, class: 'vr-trait', pathLength: 1, fill: 'none' }, g);
          if (d.style === 'encre') tr.setAttribute('filter', `url(#vr-plume-${col})`);
          svg('circle', { cx: c.xy[c.xy.length - 2], cy: c.xy[c.xy.length - 1], r: 4, class: 'vr-bout' }, g);
        } else {
          const tx = svg('text', { x: pw / 2, y: H_COURBE / 2, 'text-anchor': 'middle', class: 'vr-grad' }, g);
          tx.textContent = 'Pas assez de relevés pour une courbe.';
        }
      };
      graphe(1, 'Biomasse absorbée', 'vr-g-bio', false);
      graphe(2, 'Humains tués', 'vr-g-tues', true);

      // frise : une ligne par genre d'événement
      lignes = frise(j.evts, duree, pw, 14);
      const fb = h('div', 'vr-frise', undefined, zone);
      if (!lignes.length) {
        const p = h('p', 'vr-note', 'Aucun événement marquant relevé sur cette planète.', fb);
        p.style.paddingLeft = marge + 'px';
      } else {
        const hh = lignes.length * H_LIGNE + 6;
        const s = svg('svg', { width: W, height: hh, viewBox: `0 0 ${W} ${hh}`, role: 'img', 'aria-label': 'Frise des événements : ' + lignes.map((l) => l.total + ' ' + l.titre.toLowerCase()).join(', ') + '. Assauts : ' + compterAssauts(j.evts) + '.' }, fb);
        lignes.forEach((l, i) => {
          const y = i * H_LIGNE + H_LIGNE / 2 + 3;
          const g = svg('g', { class: 'vr-f-' + l.k }, s);
          const tx = svg('text', { x: marge - 8, y: y + 4, 'text-anchor': 'end', class: 'vr-f-titre' }, g);
          tx.textContent = l.titre;
          svg('line', { x1: marge, y1: y, x2: marge + pw, y2: y, class: 'vr-f-fil' }, g);
          for (const m of l.marques) {
            const x = marge + m.x;
            const gm = svg('g', {}, g);
            const ti = svg('title', {}, gm); ti.textContent = m.texte;
            if (m.n > 1) {
              const lw = m.n > 9 ? 20 : 16;
              svg('rect', { x: x - lw / 2, y: y - 8, width: lw, height: 16, rx: 8, class: 'vr-f-marque' }, gm);
              const n = svg('text', { x, y: y + 3.6, 'text-anchor': 'middle', class: 'vr-f-nb' }, gm);
              n.textContent = String(m.n);
            } else {
              svg('circle', { cx: x, cy: y, r: 5, class: 'vr-f-marque' + (m.plein ? '' : ' vr-creux') }, gm);
            }
          }
        });
      }
      h('div', 'vr-viseur', undefined, zone);
    };
    this.retracer = tracer;

    const cacher = (): void => { const v = zone.querySelector<HTMLElement>('.vr-viseur'); if (v) v.style.opacity = '0'; lecture.textContent = defaut; };
    const viser = (e: PointerEvent): void => {
      const box = zone.getBoundingClientRect();
      const px = e.clientX - box.left - plot.x;
      if (px < -6 || px > plot.w + 6 || j.pts.length < 3) { cacher(); return; }
      const x = Math.max(0, Math.min(plot.w, px));
      const i = releveProche(j.pts, (x / plot.w) * duree);
      const xr = i >= 0 ? Math.min(1, j.pts[i] / duree) * plot.w : x;
      const viseur = zone.querySelector<HTMLElement>('.vr-viseur');
      if (viseur) { viseur.style.opacity = '1'; viseur.style.transform = `translateX(${plot.x + xr}px)`; }
      const proches: string[] = [];
      for (const l of lignes) for (const m of l.marques) if (Math.abs(m.x - x) <= 9) proches.push(m.texte.replace(/^.*? : /, ''));
      lecture.textContent = (i >= 0 ? minutes(j.pts[i]) + ' : ' + milliers(j.pts[i + 1]) + ' de biomasse, ' + milliers(j.pts[i + 2]) + ' humains tués.' : '')
        + (proches.length ? ' ' + proches.slice(0, 3).join(' ; ') + '.' : '');
    };
    zone.addEventListener('pointermove', viser);
    zone.addEventListener('pointerdown', viser);
    zone.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') cacher(); });

    // ---- mention de fin
    const men = h('div', 'vr-mention', undefined, corps);
    h('b', undefined, r.mention.titre, men);
    h('span', undefined, r.mention.texte, men);

    // ---- pied : partager, continuer
    const pied = h('footer', 'vr-pied', undefined, panneau);
    const etat = h('span', 'vr-etat', undefined, pied);
    etat.setAttribute('role', 'status');
    const b1 = h('button', 'vx-btn vr-partager', 'Partager', pied);
    b1.title = 'Partage ou copie un résumé en texte';
    b1.addEventListener('click', () => {
      b1.disabled = true;
      const texte = resumeTexte(r);
      partagerDepuisClic('Voracine : ' + r.titre, texte).then((x) => {
        etat.textContent = x.message;
        if (x.issue === 'zone') montrerZoneCopie(corps, men, texte, 'vr-copie');
      }, () => { etat.textContent = 'Partage impossible.'; }).then(() => { b1.disabled = false; });
    });
    const b2 = h('button', 'vx-btn vr-continuer', 'Continuer', pied);
    b2.title = 'Vers la planète ' + (r.planete + 1);
    let parti = false;
    b2.addEventListener('click', () => { if (parti) return; parti = true; this.fermer(); act.continuer(); });

    window.addEventListener('keydown', this.onKey, true);
    window.addEventListener('keyup', this.onKey, true);
    window.addEventListener('resize', this.onResize);
    tracer();
    try { b2.focus({ preventScroll: true }); } catch { /* rien */ }
  }
}
