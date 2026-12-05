/** Mode photo : interface (barre d'outils translucide, aperçu du filtre, vignette, bandeau, chaleur). */
import { h } from './dom';
import { FILTRES, HEURES, cssFiltre, filtreParId, hauteurBandeau, vignetteCss } from './modePhoto';
import type { EtatPhoto } from './modePhoto';
import { teinter } from '../render/teintes';

export interface RappelsPhoto {
  /** une option ou le filtre a changé : l'état complet */
  changer(e: EtatPhoto): void;
  declencher(): void;
  quitter(): void;
}

type CleBascule = 'humains' | 'bibittes' | 'vignette' | 'cadre';

/** Les couches et la barre du mode photo, posées dans la racine du jeu (cachées hors du mode). */
export class InterfacePhoto {
  readonly chaleur: HTMLCanvasElement;
  private readonly filtre: HTMLElement;
  private readonly vignette: HTMLElement;
  private readonly bandeau: HTMLElement;
  private readonly bandeauT: HTMLElement;
  private readonly bandeauD: HTMLElement;
  private readonly barre: HTMLElement;
  private readonly msg: HTMLElement;
  private readonly reglages: HTMLElement;
  private readonly declencheur: HTMLButtonElement;
  private readonly chipsFiltres: HTMLButtonElement[] = [];
  private readonly chipsHeures: HTMLButtonElement[] = [];
  private readonly bascules: { cle: CleBascule; b: HTMLButtonElement }[] = [];
  private etat: EtatPhoto | null = null;
  private msgTimer = 0;

  constructor(private readonly racine: HTMLElement, private readonly cb: RappelsPhoto) {
    // aperçu du filtre : ce qui est derrière (carte, voiles de nuit) est filtré, la barre reste nette
    this.filtre = h('div', 'vx-photo vx-photo-filtre', undefined, racine);
    this.vignette = h('div', 'vx-photo vx-photo-vignette', undefined, racine);
    this.chaleur = h('canvas', 'vx-photo vx-photo-chaleur', undefined, racine);
    this.bandeau = h('div', 'vx-photo vx-photo-bandeau', undefined, racine);
    this.bandeauT = h('b', undefined, 'Voracine', this.bandeau);
    this.bandeauD = h('span', undefined, '', this.bandeau);
    this.barre = h('div', 'vx-photo vx-photo-barre', undefined, racine);
    this.barre.setAttribute('role', 'toolbar');
    this.barre.setAttribute('aria-label', 'Mode photo');
    for (const e of [this.filtre, this.vignette, this.chaleur, this.bandeau, this.barre]) e.hidden = true;
    for (const e of [this.chaleur, this.filtre, this.vignette, this.bandeau]) e.setAttribute('aria-hidden', 'true');

    const filtres = h('div', 'vx-photo-ligne vx-photo-filtres', undefined, this.barre);
    filtres.setAttribute('role', 'group');
    filtres.setAttribute('aria-label', 'Filtres');
    for (const f of FILTRES) {
      const b = h('button', 'vx-btn vx-photo-chip', f.nom, filtres);
      b.type = 'button';
      b.addEventListener('click', () => { this.cb.changer({ ...this.courant(), filtre: f.id, vignette: f.vignette, heure: f.heure }); });
      this.chipsFiltres.push(b);
    }

    this.reglages = h('div', 'vx-photo-reglages', undefined, this.barre);
    this.reglages.hidden = true;
    const opts = h('div', 'vx-photo-ligne', undefined, this.reglages);
    opts.setAttribute('role', 'group');
    opts.setAttribute('aria-label', 'Options');
    const defs: [CleBascule, string][] = [['humains', 'Humains'], ['bibittes', 'Bibittes'], ['vignette', 'Vignette'], ['cadre', 'Cadre']];
    for (const [cle, nom] of defs) {
      const b = h('button', 'vx-btn vx-photo-chip', nom, opts);
      b.type = 'button';
      b.addEventListener('click', () => { const e = this.courant(); this.cb.changer({ ...e, [cle]: !e[cle] }); });
      this.bascules.push({ cle, b });
    }
    const heures = h('div', 'vx-photo-ligne', undefined, this.reglages);
    heures.setAttribute('role', 'group');
    heures.setAttribute('aria-label', 'Heure du jour');
    h('span', 'vx-photo-lib', 'Heure', heures);
    for (const hr of HEURES) {
      const b = h('button', 'vx-btn vx-photo-chip', hr.nom, heures);
      b.type = 'button';
      b.addEventListener('click', () => { this.cb.changer({ ...this.courant(), heure: hr.id }); });
      this.chipsHeures.push(b);
    }

    const actions = h('div', 'vx-photo-ligne vx-photo-actions', undefined, this.barre);
    const q = h('button', 'vx-btn vx-photo-chip', 'Quitter', actions);
    q.type = 'button';
    q.addEventListener('click', () => this.cb.quitter());
    const r = h('button', 'vx-btn vx-photo-chip', 'Réglages', actions);
    r.type = 'button';
    r.setAttribute('aria-expanded', 'false');
    r.addEventListener('click', () => {
      this.reglages.hidden = !this.reglages.hidden;
      r.setAttribute('aria-expanded', String(!this.reglages.hidden));
      r.classList.toggle('vx-on', !this.reglages.hidden);
    });
    this.declencheur = h('button', 'vx-btn vx-photo-declencheur', 'Photo', actions);
    this.declencheur.type = 'button';
    this.declencheur.setAttribute('aria-label', 'Prendre la photo');
    this.declencheur.addEventListener('click', () => this.cb.declencher());
    this.msg = h('div', 'vx-photo-msg', '', this.barre);
    this.msg.setAttribute('role', 'status');
    this.msg.setAttribute('aria-live', 'polite');
  }

  private courant(): EtatPhoto { return this.etat as EtatPhoto; }

  get visible(): boolean { return !this.barre.hidden; }

  /** Montre l'interface (le HUD est caché par la classe de la racine). */
  montrer(e: EtatPhoto, lignes: { titre: string; detail: string }): void {
    this.barre.hidden = false;
    this.racine.style.setProperty('--ph-accent', teinter('#7a2a5a'));
    this.racine.style.setProperty('--ph-vif', teinter('#ff58c8'));
    this.racine.style.setProperty('--ph-clair', teinter('#ffe2f2'));
    this.bandeauT.textContent = lignes.titre;
    this.bandeauD.textContent = lignes.detail;
    this.maj(e);
    this.dire('');
  }

  cacher(): void {
    for (const el of [this.filtre, this.vignette, this.chaleur, this.bandeau, this.barre]) el.hidden = true;
    this.etat = null;
    window.clearTimeout(this.msgTimer);
    this.racine.style.removeProperty('--ph-bandeau');
  }

  /** Reflète l'état : filtre de l'aperçu, vignette, bandeau, pastilles. */
  maj(e: EtatPhoto): void {
    this.etat = e;
    const f = filtreParId(e.filtre);
    const css = cssFiltre(f);
    this.filtre.style.setProperty('backdrop-filter', css);
    this.filtre.style.setProperty('-webkit-backdrop-filter', css);
    this.filtre.hidden = css === 'none';
    this.vignette.hidden = !e.vignette;
    this.vignette.style.background = vignetteCss(f.ombre);
    this.chaleur.hidden = !(f.chaleur && (e.humains || e.bibittes));
    this.bandeau.hidden = !e.cadre;
    this.racine.style.setProperty('--ph-bandeau', e.cadre ? this.hauteurBandeauCss() + 'px' : '0px');
    FILTRES.forEach((x, i) => this.pastille(this.chipsFiltres[i], x.id === e.filtre));
    HEURES.forEach((x, i) => this.pastille(this.chipsHeures[i], x.id === e.heure));
    for (const { cle, b } of this.bascules) this.pastille(b, e[cle]);
  }

  /** Hauteur du bandeau d'aperçu, en pixels CSS (la même proportion que dans l'image enregistrée). */
  hauteurBandeauCss(): number {
    return hauteurBandeau(this.racine.clientWidth || 1, this.racine.clientHeight || 1);
  }

  private pastille(b: HTMLButtonElement, on: boolean): void {
    b.classList.toggle('vx-on', on);
    b.setAttribute('aria-pressed', String(on));
  }

  /** Taille du canvas de chaleur de l'aperçu (suit la vue). */
  ajuster(w: number, hh: number, dpr: number): void {
    const pw = Math.max(1, Math.round(w * dpr)), ph = Math.max(1, Math.round(hh * dpr));
    if (this.chaleur.width !== pw) this.chaleur.width = pw;
    if (this.chaleur.height !== ph) this.chaleur.height = ph;
  }

  /** Message court sous les boutons (le HUD et ses messages sont cachés pendant la prise de vue). */
  dire(t: string): void {
    this.msg.textContent = t;
    window.clearTimeout(this.msgTimer);
    if (t) this.msgTimer = window.setTimeout(() => { this.msg.textContent = ''; }, 6000);
  }

  occupe(oui: boolean): void { this.declencheur.disabled = oui; }
}
