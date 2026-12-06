/** Recette de finitions (versions 85 à 88) : formes des fragments célestes, voile de météo dans les photos et la nuit, cadrage des portraits. */
import { describe, expect, it } from 'vitest';
import { NodeKind } from '../../src/sim/types';
import { contourFragment, couleurFragment, formeFragment } from '../../src/render/meteores';
import { opaciteCalque } from '../../src/ui/modePhoto';
import { rayonAnneauLointain } from '../../src/render/serpentDessin';
import { dureeDerive } from '../../src/ui/archeUi';
import { BANDEAU_BAC_BAS, decalageBandeau } from '../../src/ui/hud';
import { attenuationVoile, VOILE } from '../../src/ui/regles';
import { echelleFiche, TAILLE_FICHE } from '../../src/ui/portraits';
import { listeBestiaire } from '../../src/ui/bestiaire';
import { demiLutin } from '../../src/render/humains';
import type { HumanId } from '../../src/sim/types';

const FRAGMENTS = [NodeKind.FragmentIchor, NodeKind.FragmentNeurogel, NodeKind.FragmentOr];

describe('fragments célestes : une forme par matière', () => {
  it('les trois matières ont trois formes différentes', () => {
    const formes = FRAGMENTS.map(formeFragment);
    expect(new Set(formes).size).toBe(3);
    expect(formes).toEqual(['goutte', 'etoile', 'losange']);
  });

  it('en daltonisme et en contraste la couleur est la même : la forme seule distingue', () => {
    for (const mode of ['daltonisme', 'contraste']) {
      expect(new Set(FRAGMENTS.map((k) => couleurFragment(k, mode))).size).toBe(1);
      expect(new Set(FRAGMENTS.map((k) => formeFragment(k))).size).toBe(3);
    }
    expect(new Set(FRAGMENTS.map((k) => couleurFragment(k, 'normales'))).size).toBe(3);
  });

  it('les contours tiennent dans le rayon et diffèrent nettement (nombre de sommets, largeur)', () => {
    const largeur = (pts: { x: number; y: number }[]): number => Math.max(...pts.map((p) => p.x)) - Math.min(...pts.map((p) => p.x));
    const c = { goutte: contourFragment('goutte'), etoile: contourFragment('etoile'), losange: contourFragment('losange') };
    for (const pts of Object.values(c)) for (const p of pts) expect(Math.hypot(p.x, p.y)).toBeLessThanOrEqual(1.001);
    expect(c.losange.length).toBe(4);
    expect(c.etoile.length).toBe(8);
    expect(c.goutte.length).toBeGreaterThan(8);
    // l'étoile est aussi large que haute, le losange est étroit
    expect(largeur(c.etoile)).toBeCloseTo(2, 5);
    expect(largeur(c.losange)).toBeLessThan(1.5);
    // la goutte a une pointe en haut et un ventre en bas : son point le plus large est sous le centre
    const ventre = c.goutte.reduce((a, b) => (Math.abs(b.x) > Math.abs(a.x) ? b : a));
    expect(ventre.y).toBeGreaterThan(0);
    expect(c.goutte[0]).toEqual({ x: 0, y: -1 });
  });
});

describe('voile de météo : photos et nuit', () => {
  it('un calque à opacité en ligne garde sa valeur, bornée', () => {
    expect(opaciteCalque('0.4', false)).toBeCloseTo(0.4);
    expect(opaciteCalque('0', true)).toBe(0);
    expect(opaciteCalque('3', false)).toBe(1);
  });

  it('le voile de météo (sans opacité en ligne) suit sa classe d état et son atténuation de nuit', () => {
    expect(opaciteCalque('', false)).toBe(0);
    expect(opaciteCalque('', true)).toBe(1);
    expect(opaciteCalque('', true, '0.35')).toBeCloseTo(0.35);
    expect(opaciteCalque('', false, '0.35')).toBe(0);
    expect(opaciteCalque('', true, 'nimporte')).toBe(1);
  });

  it('le voile est plein de jour et nettement atténué la nuit, sans jamais disparaître', () => {
    expect(attenuationVoile(0)).toBe(1);
    expect(attenuationVoile(1)).toBeLessThanOrEqual(0.4);
    expect(attenuationVoile(1)).toBeGreaterThan(0.2);
    expect(attenuationVoile(0.5)).toBeLessThan(attenuationVoile(0.2));
    expect(attenuationVoile(NaN)).toBe(1);
    expect(attenuationVoile(7)).toBe(attenuationVoile(1));
    expect(VOILE.eruption).toMatch(/^rgba\(/);
  });
});

describe('bandeau du bac à sable : jamais caché par la barre du bas', () => {
  it('ne bouge pas quand rien n occupe sa place', () => {
    expect(decalageBandeau(70, 6)).toBe(0); // la barre d'outils, sous lui
    expect(decalageBandeau(300, 150)).toBe(0); // un panneau plus haut
    expect(decalageBandeau(0, 0)).toBe(0);
  });
  it('passe juste au-dessus d une barre posée à sa place', () => {
    // barre de 44 px posée à 76 px du bas : son haut est à 120 px, le bandeau (84 px) monte à 126 px
    expect(decalageBandeau(120, 76)).toBe(120 + 6 - BANDEAU_BAC_BAS);
    expect(BANDEAU_BAC_BAS + decalageBandeau(180, 76)).toBeGreaterThanOrEqual(180);
  });
});

describe('Arche : durée de la dérive', () => {
  it('ne dit jamais « 0 min »', () => {
    expect(dureeDerive(36)).toBe('36 s');
    expect(dureeDerive(60)).toBe('1 min');
    expect(dureeDerive(125)).toBe('2 min 05 s');
    expect(dureeDerive(-3)).toBe('0 s');
  });
});

describe('Serpent céleste en vue éloignée', () => {
  it('le corps s amenuise de la tête vers la queue, sans jamais disparaître ni dépasser la tête', () => {
    const n = 13;
    let prec = 1;
    for (let i = 0; i < n; i++) {
      const r = rayonAnneauLointain(i, n);
      expect(r).toBeLessThan(prec);
      expect(r).toBeGreaterThan(0.3);
      prec = r;
    }
    expect(rayonAnneauLointain(0, 0)).toBeGreaterThan(0);
  });
});

describe('portraits du bestiaire : cadrage', () => {
  it('aucun humain ne déborde du cadre : son lutin tient dans la hauteur de la fiche (boss compris)', () => {
    for (const f of listeBestiaire()) {
      if (f.type !== 'humain') continue;
      const cote = 2 * demiLutin(f.id as HumanId) * echelleFiche(f);
      // le lutin est carré et large de marge : 1,9 fois la hauteur du cadre reste un sujet entier à l'image
      expect(cote, f.id).toBeLessThanOrEqual(TAILLE_FICHE.h * 1.9);
      expect(cote, f.id).toBeGreaterThan(TAILLE_FICHE.h * 0.5);
    }
  });

  it('les échelles restent positives et bornées pour toutes les fiches', () => {
    for (const f of listeBestiaire()) {
      const u = echelleFiche(f);
      expect(u, f.cle).toBeGreaterThan(4);
      expect(u, f.cle).toBeLessThanOrEqual(110);
    }
  });
});
