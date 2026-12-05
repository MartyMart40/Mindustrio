/** Mode photo : filtres par nom, limites du zoom, état d'entrée et de sortie, résolution de la prise. */
import { describe, expect, it } from 'vitest';
import { Camera, ZOOM_MAX, ZOOM_MIN } from '../../src/render/camera';
import { cycleForce } from '../../src/render/cielMath';
import {
  FILTRES, HEURES, PHOTO_MAX_COTE, SessionPhoto, ZOOM_PHOTO_MAX, ZOOM_PHOTO_MIN, bornerZoomPhoto, choisirFiltre, cssFiltre, dateDuJour,
  echelleSortie, etatInitial, filtreParId, filtrerPixels, hauteurBandeau, heureForcee, modifier, tailleSortie, unitesChaudes,
} from '../../src/ui/modePhoto';
import { bandeauLignes } from '../../src/ui/photo';

const NO_DASH = new RegExp('[' + String.fromCharCode(8212) + String.fromCharCode(8211) + ']');

describe('mode photo : filtres', () => {
  it('les six filtres existent, par nom, et Naturel ne change rien', () => {
    expect(FILTRES.map((f) => f.id)).toEqual(['naturel', 'bio', 'sepia', 'nb', 'reve', 'infra']);
    expect(filtreParId('sepia').nom).toBe('Sépia');
    expect(filtreParId('inconnu').id).toBe('naturel');
    expect(cssFiltre(filtreParId('naturel'))).toBe('none');
  });

  it('chaque filtre a un filtre CSS propre, sans tiret long', () => {
    const vus = new Set<string>();
    for (const f of FILTRES) {
      expect(f.nom).not.toMatch(NO_DASH);
      expect(f.css).not.toMatch(NO_DASH);
      vus.add(cssFiltre(f));
    }
    expect(vus.size).toBe(FILTRES.length);
    expect(cssFiltre(filtreParId('nb'))).toContain('grayscale(1)');
    expect(cssFiltre(filtreParId('sepia'))).toContain('sepia(');
    expect(filtreParId('infra').chaleur).toBe(true);
    expect(filtreParId('bio').heure).toBe('nuit');
  });

  it('le flou de Rêve suit la résolution de l’image', () => {
    const f = filtreParId('reve');
    expect(cssFiltre(f, 1)).toMatch(/^blur\(1\.3px\) /);
    expect(cssFiltre(f, 3)).toMatch(/^blur\(3\.9px\) /);
  });

  it('choisir un filtre applique sa vignette et son heure, sans toucher aux autres options', () => {
    let e = modifier(etatInitial(), { humains: false, cadre: false });
    e = choisirFiltre(e, 'bio');
    expect(e.filtre).toBe('bio');
    expect(e.vignette).toBe(true);
    expect(e.heure).toBe('nuit');
    expect(e.humains).toBe(false);
    expect(e.cadre).toBe(false);
    e = choisirFiltre(e, 'naturel');
    expect(e.vignette).toBe(false);
    expect(e.heure).toBe('auto');
  });

  it('une heure inconnue est ignorée ; auto ne force rien', () => {
    const e = modifier(etatInitial(), { heure: 'minuit' as never });
    expect(e.heure).toBe('auto');
    expect(heureForcee(e)).toBeNull();
    expect(heureForcee(modifier(e, { heure: 'nuit' }))).toBe('nuit');
    expect(HEURES.map((x) => x.id)).toEqual(['auto', 'jour', 'crepuscule', 'nuit']);
  });

  it('les heures forcées donnent des cycles cohérents (sans toucher au tic)', () => {
    expect(cycleForce('jour')).toEqual({ nuit: 0, chaud: 0 });
    expect(cycleForce('nuit')).toEqual({ nuit: 1, chaud: 0 });
    expect(cycleForce('crepuscule').chaud).toBe(1);
    expect(cycleForce('crepuscule').nuit).toBeCloseTo(0.5, 5);
  });

  it('le repli sur les pixels applique bien les filtres', () => {
    const gris = [200, 100, 50, 255];
    filtrerPixels(gris, 'grayscale(1)');
    expect(gris[0]).toBe(gris[1]); expect(gris[1]).toBe(gris[2]);
    const sombre = [200, 100, 50, 255];
    filtrerPixels(sombre, 'brightness(0.5)');
    expect(sombre.slice(0, 3)).toEqual([100, 50, 25]);
    const sepia = [128, 128, 128, 255];
    filtrerPixels(sepia, 'sepia(1)');
    expect(sepia[0]).toBeGreaterThan(sepia[1]);
    expect(sepia[1]).toBeGreaterThan(sepia[2]);
    const contraste = [10, 250, 128, 255];
    filtrerPixels(contraste, 'contrast(3)');
    expect(contraste[0]).toBe(0); expect(contraste[1]).toBe(255);
    const intact = [10, 20, 30, 255];
    filtrerPixels(intact, 'none');
    filtrerPixels(intact, 'blur(3px)');
    expect(intact).toEqual([10, 20, 30, 255]);
  });

  it('infrarouge : humains et bibittes vivants à l’air libre seulement, selon les options', () => {
    const etat = {
      humans: new Map([[1, { x: 1, y: 1, hp: 5 }], [2, { x: 2, y: 2, hp: 0 }]]),
      creatures: new Map([[1, { x: 3, y: 3, hp: 2 }], [2, { x: 4, y: 4, hp: 2, burrow: true }]]),
    };
    expect(unitesChaudes(etat, true, true)).toEqual([{ x: 1, y: 1, humain: true }, { x: 3, y: 3, humain: false }]);
    expect(unitesChaudes(etat, false, true)).toHaveLength(1);
    expect(unitesChaudes(etat, false, false)).toHaveLength(0);
  });
});

describe('mode photo : zoom et résolution', () => {
  it('le zoom de la photo est plus large que celui du jeu et reste borné', () => {
    expect(ZOOM_PHOTO_MIN).toBeLessThan(ZOOM_MIN);
    expect(ZOOM_PHOTO_MAX).toBeGreaterThan(ZOOM_MAX);
    expect(bornerZoomPhoto(0.1)).toBe(ZOOM_PHOTO_MIN);
    expect(bornerZoomPhoto(1000)).toBe(ZOOM_PHOTO_MAX);
    expect(bornerZoomPhoto(20)).toBe(20);
    expect(bornerZoomPhoto(NaN)).toBe(22);
  });

  it('la caméra respecte les bornes qu’on lui donne', () => {
    const c = new Camera();
    c.zoomAt(100, 100, 1000);
    expect(c.zoom).toBe(ZOOM_MAX);
    c.zoomMin = ZOOM_PHOTO_MIN; c.zoomMax = ZOOM_PHOTO_MAX;
    c.zoomAt(100, 100, 1000);
    expect(c.zoom).toBe(ZOOM_PHOTO_MAX);
    c.zoomAt(100, 100, 1e-6);
    expect(c.zoom).toBe(ZOOM_PHOTO_MIN);
  });

  it('résolution : écran fois densité, jamais plus de 4096 pixels de côté', () => {
    expect(tailleSortie(412, 860, 1)).toEqual({ w: 412, h: 860 });
    expect(tailleSortie(412, 860, 3)).toEqual({ w: 1236, h: 2580 });
    const grand = tailleSortie(3840, 2160, 2);
    expect(Math.max(grand.w, grand.h)).toBe(PHOTO_MAX_COTE);
    expect(grand.w / grand.h).toBeCloseTo(3840 / 2160, 2);
    expect(echelleSortie(412, 860, 0)).toBe(1);
    expect(echelleSortie(412, 860, NaN)).toBe(1);
    expect(echelleSortie(100000, 10, 1)).toBeLessThan(0.05);
  });

  it('le bandeau suit la même formule que l’image', () => {
    expect(hauteurBandeau(412, 860)).toBe(Math.round(Math.max(10, Math.round(412 / 34)) * 3.4));
    expect(hauteurBandeau(1236, 2580)).toBeGreaterThan(hauteurBandeau(412, 860));
  });

  it('le bandeau porte la planète, le stade et la date, sans tiret long', () => {
    const l = bandeauLignes('Terra', '2', '12:03', dateDuJour(new Date(2026, 11, 5)));
    expect(l.detail).toContain('Terra');
    expect(l.detail).toContain('Stade 2');
    expect(l.detail).toContain('2026');
    expect(l.detail).not.toMatch(NO_DASH);
    expect(bandeauLignes('Terra', '2', '12:03').detail).toBe('Terra · Stade 2 · 12:03');
  });
});

describe('mode photo : entrée et sortie', () => {
  function monde(v = 2) {
    const cam = new Camera();
    cam.x = 41.5; cam.y = -7.25; cam.zoom = 17.5;
    const hotes = { vitesse: v, journal: [] as number[] };
    const s = new SessionPhoto({ cam, vitesse: () => hotes.vitesse, fixerVitesse: (n) => { hotes.vitesse = n; hotes.journal.push(n); } });
    return { cam, hotes, s };
  }

  it('l’entrée met en pause et élargit le zoom', () => {
    const { cam, hotes, s } = monde(3);
    expect(s.entrer()).toBe(true);
    expect(s.actif).toBe(true);
    expect(hotes.vitesse).toBe(0);
    expect(cam.zoomMin).toBe(ZOOM_PHOTO_MIN);
    expect(cam.zoomMax).toBe(ZOOM_PHOTO_MAX);
    expect(s.entrer()).toBe(false);
  });

  it('la sortie rend caméra, bornes et vitesse exactement', () => {
    const { cam, hotes, s } = monde(3);
    s.entrer();
    cam.x = 900; cam.y = 900;
    cam.zoomAt(50, 50, 0.01);
    expect(cam.zoom).toBe(ZOOM_PHOTO_MIN);
    expect(s.sortir()).toBe(true);
    expect(s.actif).toBe(false);
    expect({ x: cam.x, y: cam.y, zoom: cam.zoom }).toEqual({ x: 41.5, y: -7.25, zoom: 17.5 });
    expect(cam.zoomMin).toBe(ZOOM_MIN);
    expect(cam.zoomMax).toBe(ZOOM_MAX);
    expect(hotes.vitesse).toBe(3);
    expect(s.sortir()).toBe(false);
  });

  it('un jeu déjà en pause reste en pause à la sortie', () => {
    const { hotes, s } = monde(0);
    s.entrer(); s.sortir();
    expect(hotes.vitesse).toBe(0);
    expect(hotes.journal).toEqual([0]);
  });

  it('les options survivent à une sortie et à une nouvelle entrée sans toucher à la caméra', () => {
    const { cam, s } = monde(1);
    s.entrer();
    s.etat = choisirFiltre(s.etat, 'infra');
    s.sortir();
    expect(s.etat.filtre).toBe('infra');
    s.entrer(); s.sortir();
    expect(cam.zoom).toBe(17.5);
  });
});
