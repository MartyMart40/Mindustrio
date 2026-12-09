/**
 * Carte galactique : l'écran. Un calque plein écran (classes .vg-) posé au-dessus du jeu, avec un seul
 * canvas dessiné par galaxieDessin.ts. Deux usages :
 *  - la carte libre (Menu ou accueil) : glisser, pincer ou molette, toucher une planète pour sa fiche ;
 *  - le voyage (essaimage) : une comète de spores file de la planète conquise à la suivante, la caméra
 *    plonge vers l'arrivée, puis la chute du cerveau prend la suite. Un toucher saute une étape.
 * En Effets réduits : image fixe, redessinée seulement quand quelque chose change, voyage en fondu.
 * La boucle d'animation s'arrête dès que le calque est fermé. Rien ici ne touche la simulation.
 */
import { gesteVerbe } from './geste';
import './galaxie.css';
import { h } from './dom';
import { boucleTab } from './focus';
import { creerBoutonPasser, toucheAcceptee } from './passer';
import type { ModeCouleurs } from '../render/couleurs';
import type { Style } from '../render/style';
import {
  apresPasserVoyage, apresTapVoyage, bornerVue, cadrageInitial, chronoVoyage, fichePlanete, fonduFinal, marqueDepart, nombrePlanetes, opaciteCarte, planeteSous,
  positionPlanete, progresComete, rayonPlanete, vueVoyage, zoomEntier, zoomerAutour,
} from './galaxie';
import { planeteVoisine } from './galaxie';
import type { Records, Vue } from './galaxie';
import { DessinGalaxie, couleurColonie, sceneVide } from './galaxieDessin';

export interface EtatCarte {
  /** planète où se trouve la colonie */
  actuelle: number;
  /** sa forteresse est tombée */
  conquise: boolean;
  /** temps de jeu sur cette planète (tics) et tics par seconde */
  tics: number;
  tps: number;
  records: Records;
}

export interface CarteHooks {
  etat(): EtatCarte;
  style(): Style;
  mode(): ModeCouleurs;
  /** change quand la teinte de colonie, le style ou le mode changent : les lutins sont alors refaits */
  apparence(): string;
  leger(): boolean;
  reduit(): boolean;
  /** nappe spatiale tant que la carte est à l'écran */
  nappe(on: boolean): void;
  son(nom: 'comete' | 'ui'): void;
}

export interface ArriveeVoyage { titre: string; sub: string; gene: string }
export interface VoyageOpts {
  /** planète quittée */
  de: number;
  /** la chute du cerveau suit : la séquence finit couverte, sans rendre l'écran au jeu */
  enchaine: boolean;
  phrase: string;
  /** change de monde, écran couvert. Null si l'essaimage a échoué (déjà annoncé). */
  mid(): ArriveeVoyage | null;
  /** fin de séquence, réussie ou non ; `passee` : le joueur l'a passée (Échap, Espace, Entrée ou « Passer »), la suite peut l'être aussi */
  end(passee?: boolean): void;
}

export class CarteGalactique {
  private root: HTMLElement;
  private hooks: CarteHooks;
  private layer: HTMLElement | null = null;
  /** l'élément qui avait le focus avant l'ouverture de la carte (rendu à la fermeture) */
  private avant: HTMLElement | null = null;
  private cv: HTMLCanvasElement | null = null;
  private g: CanvasRenderingContext2D | null = null;
  private dessin: DessinGalaxie | null = null;
  private scene = sceneVide();
  private vue: Vue = { x: 0, y: 0, z: 40 };
  private cible: Vue = { x: 0, y: 0, z: 40 };
  private versCible = false;
  private w = 0;
  private hh = 0;
  private dpr = 1;
  private raf = 0;
  private sale = true;
  private t0 = 0;
  /** fondu sombre posé sur la carte en fin de voyage (0 à 1) */
  private voile = 0;
  private fiche: HTMLElement | null = null;
  private enVoyage = false;
  private passerVoyage: (() => void) | null = null;
  private frameVoyage: ((now: number) => boolean) | null = null;
  private ptrs = new Map<number, { x: number; y: number }>();
  private geste = { x0: 0, y0: 0, t0: 0, bouge: false, dist: 0 };
  private onKey = (e: KeyboardEvent): void => {
    if (!this.layer) return;
    // la carte est une fenêtre modale : le jeu derrière ne reçoit aucune touche (Tab et Entrée gardent leur effet par défaut)
    e.stopPropagation();
    // Tab reste dans la carte (sinon il filerait vers le Menu caché derrière)
    if (e.key === 'Tab') { boucleTab(e, this.layer); return; }
    // pendant le voyage, Échap, Espace et Entrée le passent (une seule fois par appui)
    if (this.enVoyage) { if (this.passerVoyage && toucheAcceptee(e)) { e.preventDefault(); this.passerVoyage(); } return; }
    // au clavier, les flèches (ou Début et Fin) parcourent les planètes : la fiche de la planète s'ouvre
    const n = planeteVoisine(e.key, this.scene.selection || this.scene.actuelle, this.scene.nb);
    if (n !== null) { e.preventDefault(); this.hooks.son('ui'); this.choisir(n); return; }
    if (e.key !== 'Escape') return;
    if (this.fiche) this.fermerFiche(); else this.fermer();
  };

  constructor(root: HTMLElement, hooks: CarteHooks) { this.root = root; this.hooks = hooks; }

  get ouverte(): boolean { return !!this.layer; }
  /** un voyage est à l'écran */
  get busy(): boolean { return this.enVoyage; }
  /** boucle d'animation en cours (0 quand tout est arrêté, vérifié par les essais) */
  get rafs(): number { return this.raf ? 1 : 0; }
  get vueCourante(): Vue { return this.vue; }

  // ------------------------------------------------------------ montage
  private monter(voyage: boolean): HTMLElement {
    const actif = this.layer ? this.avant : document.activeElement;
    this.demonter();
    if (actif instanceof HTMLElement && actif !== document.body) this.avant = actif;
    const style = this.hooks.style(), mode = this.hooks.mode();
    const layer = h('div', 'vg-layer vg-' + style + (mode === 'contraste' ? ' vg-contraste' : '') + (voyage ? ' vg-voyage' : ''), undefined, this.root);
    layer.style.setProperty('--vg-rose', couleurColonie(style));
    layer.setAttribute('role', 'dialog');
    layer.setAttribute('aria-label', 'Carte galactique');
    const stop = (e: Event): void => { e.stopPropagation(); };
    for (const t of ['pointerdown', 'pointermove', 'pointerup', 'mousedown', 'touchstart', 'touchmove', 'contextmenu', 'wheel', 'click', 'dblclick']) layer.addEventListener(t, stop);
    const cv = h('canvas', 'vg-cv', undefined, layer);
    this.layer = layer; this.cv = cv; this.g = cv.getContext('2d');
    const cle = this.hooks.apparence() + '|' + style + '|' + mode + '|' + (this.hooks.leger() ? 'l' : 'h');
    if (!this.dessin || this.dessin.cle !== cle) this.dessin = new DessinGalaxie(style, mode, this.hooks.leger(), cle);
    this.t0 = performance.now();
    this.sale = true;
    this.w = 0;
    window.addEventListener('keydown', this.onKey, true);
    return layer;
  }

  private demonter(): void {
    if (this.raf) { cancelAnimationFrame(this.raf); this.raf = 0; }
    window.removeEventListener('keydown', this.onKey, true);
    if (this.layer) { this.layer.remove(); try { this.hooks.nappe(false); } catch { /* rien */ } }
    this.layer = null; this.cv = null; this.g = null; this.fiche = null;
    const avant = this.avant; this.avant = null;
    // le focus revient là où il était (bouton du Menu ou de l'accueil), s'il existe encore à l'écran
    if (avant && avant.isConnected && !avant.closest('[hidden]')) avant.focus({ preventScroll: true });
    this.ptrs.clear();
    this.enVoyage = false; this.frameVoyage = null; this.passerVoyage = null;
  }

  private mesurer(): boolean {
    const layer = this.layer, cv = this.cv, g = this.g;
    if (!layer || !cv || !g) return false;
    const w = layer.clientWidth, hh = layer.clientHeight;
    const dpr = this.hooks.leger() ? 1 : Math.min(2, window.devicePixelRatio || 1);
    if (w !== this.w || hh !== this.hh || dpr !== this.dpr || cv.width !== Math.max(1, Math.round(w * dpr))) {
      const premier = this.w === 0;
      this.w = w; this.hh = hh; this.dpr = dpr;
      cv.width = Math.max(1, Math.round(w * dpr)); cv.height = Math.max(1, Math.round(hh * dpr));
      this.sale = true;
      if (!premier && !this.enVoyage) bornerVue(this.vue, w, hh, this.scene.nb);
    }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    return w > 0 && hh > 0;
  }

  private lancer(): void { if (!this.raf && this.layer) this.raf = requestAnimationFrame(this.pas); }

  private pas = (now: number): void => {
    this.raf = 0;
    const g = this.g, dessin = this.dessin;
    if (!this.layer || !g || !dessin) return;
    if (!this.mesurer()) { this.raf = requestAnimationFrame(this.pas); return; }
    const sc = this.scene;
    if (this.frameVoyage) {
      if (!this.frameVoyage(now)) return;
      this.sale = true;
    }
    if (dessin.reste > 0) this.sale = true;
    dessin.preparer(sc.nb, 3);
    if (this.versCible) {
      const v = this.vue, c = this.cible;
      v.x += (c.x - v.x) * 0.16; v.y += (c.y - v.y) * 0.16; v.z += (c.z - v.z) * 0.16;
      if (Math.abs(c.x - v.x) * v.z < 0.5 && Math.abs(c.y - v.y) * v.z < 0.5 && Math.abs(c.z - v.z) < 0.004 * v.z) { v.x = c.x; v.y = c.y; v.z = c.z; this.versCible = false; }
      this.sale = true;
    }
    if (!sc.fixe || this.sale) {
      this.sale = dessin.dessiner(g, this.w, this.hh, this.vue, sc, (now - this.t0) / 1000, this.dpr);
      if (this.voile > 0) { g.globalAlpha = this.voile; g.fillStyle = '#07041a'; g.fillRect(0, 0, this.w, this.hh); g.globalAlpha = 1; }
    }
    this.raf = requestAnimationFrame(this.pas);
  };

  // ------------------------------------------------------------ carte libre
  /** Ouvre la carte (Menu ou accueil), cadrée sur toute la galaxie. */
  ouvrir(): void {
    const e = this.hooks.etat();
    const layer = this.monter(false);
    const sc = this.scene;
    sc.nb = nombrePlanetes(e.actuelle); sc.actuelle = e.actuelle; sc.selection = 0; sc.marqueActuelle = e.conquise ? 1 : 0;
    sc.devoile = 0; sc.devoileK = 0; sc.comete = 0; sc.basLibre = 0; sc.fixe = this.hooks.reduit();
    this.voile = 0;
    const tete = h('div', 'vg-tete', undefined, layer);
    const tt = h('div', undefined, undefined, tete);
    h('h2', undefined, 'Carte galactique', tt);
    h('p', undefined, 'Glisse pour explorer, pince ou molette pour zoomer, ' + gesteVerbe() + ' une planète. Au clavier : flèches pour parcourir les planètes.', tt);
    const x = h('button', 'vx-btn vx-close', 'Fermer', tete);
    x.addEventListener('click', () => { this.hooks.son('ui'); this.fermer(); });
    x.focus({ preventScroll: true });
    const zoom = h('div', 'vg-zoom', undefined, layer);
    const bouton = (txt: string, label: string, fn: () => void): void => {
      const b = h('button', 'vx-btn', txt, zoom);
      b.setAttribute('aria-label', label); b.title = label;
      b.addEventListener('click', fn);
    };
    bouton('+', 'Zoomer', () => this.zoomBouton(1.6));
    bouton('-', 'Dézoomer', () => this.zoomBouton(1 / 1.6));
    bouton('Tout', 'Voir toute la galaxie', () => { this.fermerFiche(); this.allerA(0, 0, zoomEntier(this.w, this.hh, sc.nb)); });
    bouton('Moi', 'Aller à ma colonie', () => this.choisir(sc.actuelle));
    const lg = h('ul', 'vg-legende', undefined, layer);
    const item = (cls: string, txt: string): void => { const li = h('li', cls, undefined, lg); h('i', undefined, undefined, li); li.appendChild(document.createTextNode(txt)); };
    item('vg-l-conquise', 'Conquise (veines de la colonie)');
    item('vg-l-actuelle', 'Ta colonie');
    item('vg-l-voilee', 'Voilée');
    item('vg-l-lune', 'Lune : Croiseur précoce');
    item('vg-l-anneau', 'Anneau : Zeppelin');
    this.brancher();
    this.mesurer();
    cadrageInitial(this.w || 400, this.hh || 800, sc.nb, sc.actuelle, this.vue);
    this.versCible = false;
    try { this.hooks.nappe(true); } catch { /* rien */ }
    this.lancer();
  }

  fermer(): void { this.demonter(); }

  private zoomBouton(f: number): void {
    const v = this.versCible ? this.cible : this.vue;
    this.cible.x = v.x; this.cible.y = v.y; this.cible.z = v.z;
    zoomerAutour(this.cible, f, this.w / 2, this.hh / 2, this.w, this.hh, this.scene.nb);
    if (this.scene.fixe) { this.vue.x = this.cible.x; this.vue.y = this.cible.y; this.vue.z = this.cible.z; } else this.versCible = true;
    this.sale = true;
  }

  /** Mène la vue vers un point et un zoom (en douceur, ou d'un coup en Effets réduits). */
  allerA(x: number, y: number, z: number, direct = false): void {
    this.cible.x = x; this.cible.y = y; this.cible.z = z;
    bornerVue(this.cible, this.w, this.hh, this.scene.nb);
    if (direct || this.scene.fixe) { this.vue.x = this.cible.x; this.vue.y = this.cible.y; this.vue.z = this.cible.z; this.versCible = false; }
    else this.versCible = true;
    this.sale = true;
  }

  /** Centre la carte sur la planète n, au zoom voulu (rayon de la planète à l'écran, en pixels). */
  centrer(n: number, rayonPx?: number, direct = false): void {
    const p = positionPlanete(n);
    const z = rayonPx !== undefined ? rayonPx / rayonPlanete(n) : Math.max(this.vue.z, zoomEntier(this.w, this.hh, this.scene.nb) * 1.9);
    // la fiche couvre le bas (petit écran) ou la droite : la planète se place dans la partie libre
    const bas = this.fiche && this.w <= 700 ? this.fiche.offsetHeight / 2 : 0;
    const dx = this.fiche && this.w > 700 ? this.fiche.offsetWidth / 2 : 0;
    this.allerA(p.x + dx / z, p.y + bas / z, z, direct);
  }

  /** Ouvre la fiche de la planète n et la met en vue. */
  choisir(n: number, rayonPx?: number, direct = false): void {
    const layer = this.layer, dessin = this.dessin;
    if (!layer || !dessin || this.enVoyage || n < 1 || n > this.scene.nb) return;
    this.fermerFiche();
    const e = this.hooks.etat();
    const f = fichePlanete(n, { actuelle: e.actuelle, records: e.records, tps: e.tps, ticsActuels: e.tics, conquiseActuelle: e.conquise });
    const box = h('div', 'vg-fiche', undefined, layer);
    box.setAttribute('aria-live', 'polite');
    const tete = h('div', 'vg-fiche-tete', undefined, box);
    const pc = h('canvas', undefined, undefined, tete);
    pc.width = pc.height = 128;
    const pg = pc.getContext('2d');
    if (pg) pg.drawImage(dessin.portrait(n), 0, 0, 128, 128);
    const tt = h('div', undefined, undefined, tete);
    h('h3', undefined, f.titre, tt);
    h('p', undefined, f.etatTexte, tt);
    const x = h('button', 'vx-btn vx-close', 'Fermer', tete);
    x.setAttribute('aria-label', 'Fermer la fiche');
    x.addEventListener('click', () => this.fermerFiche());
    h('p', 'vg-desc', f.desc, box);
    const dl = h('dl', undefined, undefined, box);
    const ligne = (k: string, v: string, sous: string[] = [], cls?: string): void => {
      h('dt', undefined, k, dl);
      const dd = h('dd', cls, v, dl);
      for (const s of sous) h('span', undefined, s, dd);
    };
    ligne('Record', f.record ?? (f.etat === 'conquise' ? 'Conquise, sans temps enregistré sur cet appareil.' : 'Pas encore conquise.'), [], f.record ? 'vg-record' : undefined);
    ligne('Biome', f.biome);
    ligne('Règle', f.regle || 'Aucune règle particulière', f.lignes);
    ligne('Météo', f.meteo, f.meteoDesc ? [f.meteoDesc] : []);
    ligne('Boss attendus', f.boss.length ? '' : 'Aucun', f.boss);
    for (const t of ['pointerdown', 'wheel', 'touchmove']) box.addEventListener(t, (ev) => ev.stopPropagation());
    this.fiche = box;
    layer.classList.add('vg-a-fiche');
    this.scene.selection = n;
    this.centrer(n, rayonPx, direct);
  }

  fermerFiche(): void {
    if (this.fiche) this.fiche.remove();
    this.fiche = null;
    if (this.layer) this.layer.classList.remove('vg-a-fiche');
    this.scene.selection = 0;
    this.sale = true;
  }

  // ------------------------------------------------------------ gestes
  private brancher(): void {
    const cv = this.cv;
    if (!cv) return;
    const pos = (e: PointerEvent | WheelEvent): { x: number; y: number } => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    const ecart = (): number => { const [a, b] = [...this.ptrs.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
    cv.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      try { cv.setPointerCapture(e.pointerId); } catch { /* rien */ }
      const p = pos(e);
      this.ptrs.set(e.pointerId, p);
      if (this.ptrs.size === 1) { this.geste.x0 = p.x; this.geste.y0 = p.y; this.geste.t0 = performance.now(); this.geste.bouge = false; }
      else { this.geste.bouge = true; this.geste.dist = this.ptrs.size === 2 ? ecart() : 0; }
      this.versCible = false;
      cv.classList.add('vg-prise');
    });
    cv.addEventListener('pointermove', (e) => {
      const q = this.ptrs.get(e.pointerId);
      if (!q) return;
      const p = pos(e);
      const v = this.vue, nb = this.scene.nb;
      if (this.ptrs.size === 1) {
        if (!this.geste.bouge && Math.hypot(p.x - this.geste.x0, p.y - this.geste.y0) > 8) this.geste.bouge = true;
        if (this.geste.bouge) { v.x -= (p.x - q.x) / v.z; v.y -= (p.y - q.y) / v.z; bornerVue(v, this.w, this.hh, nb); }
        q.x = p.x; q.y = p.y;
      } else if (this.ptrs.size === 2) {
        // pincer : le milieu des deux doigts reste sur le même point de la carte, et la carte suit son déplacement
        const [a0, b0] = [...this.ptrs.values()];
        const mx0 = (a0.x + b0.x) / 2, my0 = (a0.y + b0.y) / 2;
        q.x = p.x; q.y = p.y;
        const mx = (a0.x + b0.x) / 2, my = (a0.y + b0.y) / 2;
        const d = ecart();
        v.x -= (mx - mx0) / v.z; v.y -= (my - my0) / v.z;
        if (this.geste.dist > 10 && d > 10) zoomerAutour(v, d / this.geste.dist, mx, my, this.w, this.hh, nb);
        else bornerVue(v, this.w, this.hh, nb);
        this.geste.dist = d;
      }
      this.sale = true;
    });
    const fin = (e: PointerEvent): void => {
      const q = this.ptrs.get(e.pointerId);
      if (!q) return;
      this.ptrs.delete(e.pointerId);
      if (this.ptrs.size === 0) cv.classList.remove('vg-prise');
      if (this.ptrs.size >= 1) this.geste.bouge = true;
      if (e.type === 'pointerup' && this.ptrs.size === 0 && !this.geste.bouge && performance.now() - this.geste.t0 < 600) {
        const n = planeteSous(this.vue, q.x, q.y, this.w, this.hh, this.scene.nb);
        if (n > 0) { this.hooks.son('ui'); this.choisir(n); } else this.fermerFiche();
      }
    };
    cv.addEventListener('pointerup', fin);
    cv.addEventListener('pointercancel', fin);
    cv.addEventListener('wheel', (e) => {
      e.preventDefault();
      const p = pos(e);
      this.versCible = false;
      zoomerAutour(this.vue, Math.exp(-Math.max(-120, Math.min(120, e.deltaY)) * 0.0022), p.x, p.y, this.w, this.hh, this.scene.nb);
      this.sale = true;
    }, { passive: false });
  }

  // ------------------------------------------------------------ voyage
  /**
   * Passage à la planète suivante : la carte couvre le jeu, le monde change dessous, la comète de spores
   * file le long de la route, la caméra plonge vers l'arrivée. `depart` (secondes) et `fige` (l'horloge
   * s'arrête à cet instant) servent aux essais et aux captures.
   */
  voyage(o: VoyageOpts, depart = 0, fige = false): void {
    const reduit = this.hooks.reduit();
    const c = chronoVoyage(reduit);
    const layer = this.monter(true);
    const dessin = this.dessin;
    this.enVoyage = true;
    const sc = this.scene;
    sc.nb = nombrePlanetes(o.de + 1); sc.actuelle = o.de; sc.selection = 0; sc.marqueActuelle = 0; sc.devoile = 0; sc.devoileK = 0; sc.comete = 0; sc.cometeDepuis = o.de; sc.basLibre = 0; sc.fixe = false;
    this.voile = 0;
    layer.style.opacity = '0';
    const txt = h('div', 'vg-voyage-txt', undefined, layer);
    const phrase = h('p', 'vg-phrase', o.phrase, txt);
    const arrive = h('div', undefined, undefined, txt);
    this.mesurer();
    if (dessin) { dessin.assurer(o.de); dessin.assurer(o.de + 1); if (!reduit) dessin.portrait(o.de + 1); }
    let fini = false, midFait = false, arriveeFaite = false, souffle = false, skip = depart, opa = -1, texteVu = '';
    const t0 = performance.now();
    const clock = (now: number): number => (fige ? depart : (now - t0) / 1000 + skip);
    let passee = false;
    const finir = (): void => {
      if (fini) return;
      fini = true;
      this.enVoyage = false; this.frameVoyage = null;
      // la suite (chute du cerveau) se monte avant qu'on retire la carte : pas d'éclair du jeu entre les deux
      try { o.end(passee); } finally { this.demonter(); }
    };
    layer.addEventListener('pointerdown', (e) => {
      if ((e.target as HTMLElement).closest('.passer-btn')) return;
      const now = performance.now();
      const nt = apresTapVoyage(clock(now), c);
      if (nt !== null) skip += nt - clock(now);
    });
    const passer = (): void => {
      const now = performance.now();
      const nt = apresPasserVoyage(clock(now), c);
      if (nt !== null) { skip += nt - clock(now); passee = true; passerBtn.remove(); this.passerVoyage = null; }
    };
    const passerBtn = creerBoutonPasser(layer, passer);
    this.passerVoyage = passer;
    try { this.hooks.nappe(true); } catch { /* rien */ }
    this.frameVoyage = (now: number): boolean => {
      if (fini) return false;
      const t = clock(now);
      if (!midFait && t >= c.mid) {
        midFait = true;
        let r: ArriveeVoyage | null = null;
        try { r = o.mid(); } catch (e) { console.error(e); }
        if (!r) { finir(); return false; }
        h('h1', undefined, r.titre, arrive);
        h('p', 'vg-sub', r.sub, arrive);
        if (r.gene) h('p', 'vg-gene', r.gene, arrive);
        h('p', 'vg-passer', gesteVerbe(true) + ' pour passer', arrive);
      }
      if (t >= c.fin) { finir(); return false; }
      const p = progresComete(t, c);
      if (!souffle && !reduit && t >= c.depart && t < c.arrivee) { souffle = true; this.hooks.son('comete'); }
      if (!arriveeFaite && t >= c.arrivee) { arriveeFaite = true; sc.actuelle = o.de + 1; sc.marqueActuelle = 0; sc.devoile = 0; }
      if (!arriveeFaite) {
        sc.marqueActuelle = marqueDepart(t, c, reduit);
        sc.devoile = o.de + 1; sc.devoileK = reduit ? 0.6 : p * p;
      }
      sc.fixe = reduit;
      sc.comete = !reduit && t >= c.depart && t < c.arrivee + 0.25 ? o.de + p : 0;
      vueVoyage(t, c, o.de, this.w, this.hh, reduit, this.vue);
      const f = fonduFinal(t, c);
      // enchaîné sur la chute : on finit dans le noir du ciel ; sinon la carte s'efface sur le jeu
      this.voile = o.enchaine ? f : 0;
      const a = Math.round((o.enchaine ? opaciteCarte(t, c) : opaciteCarte(t, c) * (1 - f)) * 50);
      if (a !== opa) { opa = a; layer.style.opacity = String(a / 50); }
      const phraseOn = t > 0.15 && t < c.arrivee - 0.35, arriveOn = midFait && t >= c.arrivee - 0.1 && t < c.zoom + 0.1;
      phrase.classList.toggle('vg-on', phraseOn);
      arrive.classList.toggle('vg-on', arriveOn);
      // aucun numéro de planète ne passe sous le texte : le dessin les omet sous le haut du bloc affiché
      const vu = arriveOn ? 'a' : phraseOn ? 'p' : '';
      if (vu !== texteVu) {
        texteVu = vu;
        const bloc = vu === 'a' ? arrive : vu === 'p' ? phrase : null;
        sc.basLibre = bloc ? Math.max(1, txt.offsetTop - bloc.offsetHeight - 10) : 0;
      }
      return true;
    };
    this.lancer();
  }

  /** Coupe tout (nouvelle partie, chargement) sans appeler la fin du voyage. */
  annuler(): void { this.demonter(); }
}
