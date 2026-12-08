import { describe, expect, it } from 'vitest';
import { EVOLUTIONS, ORGANS, ORGAN_ORDER } from '../../src/content/content';
import { organesDuStade } from '../../src/ui/stades';

describe('stades : liste des organes débloqués', () => {
  const stades = EVOLUTIONS.filter((e) => e.toStage);
  it('la liste affichée = les organes réellement débloqués à ce stade', () => {
    for (const def of stades) {
      const attendus = ORGAN_ORDER.filter((o) => ORGANS[o].stage === def.toStage).map((o) => ORGANS[o].name.toLowerCase());
      expect(organesDuStade(def.toStage as number)).toEqual(attendus);
      expect(attendus.length).toBeGreaterThan(0);
    }
  });
  it('le texte de content ne recopie aucune liste d’organes', () => {
    for (const def of stades) {
      expect(def.desc).not.toMatch(/Débloque/);
      const texte = def.desc.toLowerCase();
      for (const o of ORGAN_ORDER) expect(texte).not.toContain(ORGANS[o].name.toLowerCase());
    }
  });
});
