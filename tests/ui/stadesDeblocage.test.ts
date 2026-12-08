import { describe, expect, it } from 'vitest';
import { EVOLUTIONS, ORGANS, ORGAN_ORDER } from '../../src/content/content';
import { descAffichee, organesDuStade, phraseDeblocage } from '../../src/ui/stades';

describe('stades : liste des organes débloqués', () => {
  const stades = EVOLUTIONS.filter((e) => e.toStage);
  it('chaque stade affiche exactement les organes débloqués à ce stade', () => {
    for (const def of stades) {
      const attendus = ORGAN_ORDER.filter((o) => ORGANS[o].stage === def.toStage).map((o) => ORGANS[o].name.toLowerCase());
      expect(organesDuStade(def.toStage as number)).toEqual(attendus);
      const texte = descAffichee(def).toLowerCase();
      for (const nom of attendus) expect(texte).toContain(nom);
      if (attendus.length) expect(phraseDeblocage(def)).toContain('Débloque');
    }
  });
  it('le texte de content ne recopie aucune liste d’organes', () => {
    for (const def of stades) expect(def.desc).not.toMatch(/Débloque/);
  });
  it('aucun organe d’un autre stade n’est cité', () => {
    for (const def of stades) {
      const texte = descAffichee(def).toLowerCase();
      for (const o of ORGAN_ORDER) {
        if (ORGANS[o].stage !== def.toStage) expect(texte).not.toContain(ORGANS[o].name.toLowerCase());
      }
    }
  });
});
