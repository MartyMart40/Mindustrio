import { describe, expect, it } from 'vitest';
import {
  CHRONO_CHUTE, CHRONO_CHUTE_REDUIT, apresTapChute, chronoChute, depuisImpact, eclair, echelleCerveau, etapeChute, jouerChute,
  longueurTentacules, opaciteCerveauReduit, opaciteVoile, partCiel, progresChute, progresVue, secousse,
} from '../../src/ui/chute';
import { TAP_DELAI } from '../../src/ui/sequenceMonde';
import { PARTS_IMPACT, PIC_ASSAUT, PIC_IMPACT, echelleSfx } from '../../src/ui/mixage';
import { defaultPref, PREFS } from '../../src/ui/confort';

describe('minutage de la chute', () => {
  it('dure de 3 à 4 s en normal et 1,2 s en Effets réduits', () => {
    expect(CHRONO_CHUTE.fin).toBeGreaterThanOrEqual(3);
    expect(CHRONO_CHUTE.fin).toBeLessThanOrEqual(4);
    expect(CHRONO_CHUTE_REDUIT.fin).toBeCloseTo(1.2, 5);
    expect(chronoChute(false)).toBe(CHRONO_CHUTE);
    expect(chronoChute(true)).toBe(CHRONO_CHUTE_REDUIT);
  });
  it('les étapes se suivent dans l\'ordre', () => {
    for (const c of [CHRONO_CHUTE, CHRONO_CHUTE_REDUIT]) {
      expect(c.impact).toBeGreaterThan(0);
      expect(c.deploie).toBeGreaterThanOrEqual(c.impact);
      expect(c.ouvre).toBeGreaterThan(c.deploie);
      expect(c.fin).toBeGreaterThan(c.ouvre);
    }
    const c = CHRONO_CHUTE;
    expect(etapeChute(0, c)).toBe('chute');
    expect(etapeChute(c.impact, c)).toBe('impact');
    expect(etapeChute(c.deploie, c)).toBe('deploiement');
    expect(etapeChute(c.ouvre, c)).toBe('ouverture');
    expect(etapeChute(c.fin, c)).toBe('fin');
  });
});

describe('saut par toucher', () => {
  const c = CHRONO_CHUTE;
  it('un toucher dans le délai d\'ignorance (celui du voyage) est ignoré', () => {
    expect(apresTapChute(0, c)).toBeNull();
    expect(apresTapChute(TAP_DELAI - 0.01, c)).toBeNull();
  });
  it('un seul toucher suffit : il saute à la fin du déploiement', () => {
    expect(apresTapChute(TAP_DELAI, c)).toBe(c.ouvre);
    expect(apresTapChute(1.0, c)).toBe(c.ouvre);
    expect(apresTapChute(c.impact + 0.1, c)).toBe(c.ouvre);
  });
  it('pendant le fondu final, un toucher ne saute plus rien (il passe au jeu)', () => {
    expect(apresTapChute(c.ouvre, c)).toBeNull();
    expect(apresTapChute(c.fin - 0.1, c)).toBeNull();
  });
  it('le saut ne dépasse jamais la fin, même en version réduite', () => {
    const r = CHRONO_CHUTE_REDUIT;
    const nt = apresTapChute(TAP_DELAI, r);
    expect(nt).toBe(r.ouvre);
    expect(nt!).toBeLessThan(r.fin);
  });
});

describe('quand la chute se joue', () => {
  it('à une nouvelle partie, par défaut', () => {
    expect(jouerChute({ nouvellePartie: true, preference: 'oui' })).toBe(true);
  });
  it('jamais à la reprise d\'une sauvegarde', () => {
    expect(jouerChute({ nouvellePartie: false, preference: 'oui' })).toBe(false);
  });
  it('pas si le joueur l\'a coupée dans Confort', () => {
    expect(jouerChute({ nouvellePartie: true, preference: 'non' })).toBe(false);
  });
  it('l\'option Confort existe, oui par défaut au doigt comme à la souris', () => {
    const p = PREFS.find((x) => x.key === 'chute');
    expect(p).toBeDefined();
    expect(p!.label).toBe('Cinématique d’arrivée');
    expect(p!.choices.map((x) => x.value)).toEqual(['oui', 'non']);
    expect(defaultPref('chute', true)).toBe('oui');
    expect(defaultPref('chute', false)).toBe('oui');
  });
});

describe('courbes de la chute', () => {
  const c = CHRONO_CHUTE;
  it('la météorite accélère jusqu\'au point d\'impact et la vue arrive au cadrage habituel', () => {
    expect(progresChute(0, c)).toBe(0);
    expect(progresChute(c.impact, c)).toBe(1);
    expect(progresChute(c.impact / 2, c)).toBeLessThan(0.5);
    expect(progresVue(0, c)).toBe(0);
    expect(progresVue(c.impact, c)).toBe(1);
    expect(partCiel(0, c)).toBe(1);
    expect(partCiel(c.impact, c)).toBe(0);
  });
  it('l\'image est opaque jusqu\'à l\'ouverture, puis disparaît à la fin', () => {
    expect(opaciteVoile(0, c)).toBe(1);
    expect(opaciteVoile(c.ouvre, c)).toBe(1);
    expect(opaciteVoile(c.fin, c)).toBe(0);
    const m = opaciteVoile((c.ouvre + c.fin) / 2, c);
    expect(m).toBeGreaterThan(0);
    expect(m).toBeLessThan(1);
  });
  it('secousse et éclair : forts à l\'impact en normal, absents en Effets réduits', () => {
    expect(secousse(c.impact + 0.01, c, false)).toBeGreaterThan(3);
    expect(secousse(c.impact - 0.2, c, false)).toBe(0);
    expect(secousse(c.impact + 1, c, false)).toBe(0);
    expect(eclair(c.impact, c, false)).toBeGreaterThan(0.9);
    for (let t = 0; t <= CHRONO_CHUTE_REDUIT.fin; t += 0.05) {
      expect(secousse(t, CHRONO_CHUTE_REDUIT, true)).toBe(0);
      expect(eclair(t, CHRONO_CHUTE_REDUIT, true)).toBe(0);
    }
  });
  it('le cerveau et ses tentacules n\'apparaissent qu\'après l\'impact', () => {
    expect(echelleCerveau(c.impact - 0.1, c)).toBe(0);
    expect(longueurTentacules(c.impact - 0.1, c)).toBe(0);
    expect(echelleCerveau(c.deploie + 0.7, c)).toBeCloseTo(1, 5);
    // les tentacules jaillissent puis se replient à la longueur de repos
    const pic = longueurTentacules(c.deploie + 0.45, c);
    const repos = longueurTentacules(c.ouvre, c);
    expect(pic).toBeGreaterThan(0.8);
    expect(repos).toBeGreaterThan(0.2);
    expect(repos).toBeLessThan(pic);
    expect(depuisImpact(c.impact - 1, c)).toBe(0);
    expect(depuisImpact(c.impact + 0.5, c)).toBeCloseTo(0.5, 5);
  });
  it('en Effets réduits le cerveau apparaît en fondu, sans dépasser 1', () => {
    const r = CHRONO_CHUTE_REDUIT;
    expect(opaciteCerveauReduit(0, r)).toBe(0);
    expect(opaciteCerveauReduit(r.ouvre, r)).toBe(1);
    let prev = 0;
    for (let t = 0; t <= r.fin; t += 0.05) { const o = opaciteCerveauReduit(t, r); expect(o).toBeGreaterThanOrEqual(prev); expect(o).toBeLessThanOrEqual(1); prev = o; }
  });
  it('est une fonction pure du temps : deux appels donnent la même valeur', () => {
    for (const t of [0, 0.4, 1.2, 1.5, 2.2, 3.3]) {
      expect(longueurTentacules(t, c)).toBe(longueurTentacules(t, c));
      expect(progresChute(t, c)).toBe(progresChute(t, c));
    }
  });
});

describe('son de l\'impact', () => {
  it('reste sous le niveau de l\'alerte d\'assaut', () => {
    expect(PIC_IMPACT * echelleSfx('impact')).toBeLessThan(PIC_ASSAUT * echelleSfx('assaut'));
    expect(PARTS_IMPACT.reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(1);
  });
});
