// Les chiffres affichés pour les noctules, le Perchoir, la fusée, l'éclipse, le Fanal, le Brouilleur et la caverne de cristal
// doivent suivre leurs constantes (src/content/content.ts) : si une valeur change, le texte qui la cite doit changer avec.
import { describe, expect, it } from 'vitest';
import { BIOMES, BROUILLEUR, CREATURES, ECLIPSE, FANAL, FUSEE, HAUTS_FAITS_NEUFS, HUMANS, NOCTULE, ORGANS } from '../../src/content/content';
import * as content from '../../src/content/content';
import { minutesEclipse, organFacts } from '../../src/ui/codex';
import { CONSEIL_ECLIPSE, eclipseAnnonceJournal } from '../../src/ui/eclipseUi';
import { conseilFanal } from '../../src/ui/fanalUi';
import { HAUTS_FAITS } from '../../src/ui/hautsFaits';
import { NOUVEAUTES } from '../../src/ui/nouveautes';
import { TPS } from '../../src/sim/types';

const MOTS: Record<number, string> = { 1: 'Un', 2: 'Deux', 3: 'Trois', 4: 'Quatre', 5: 'Cinq', 6: 'Six', 7: 'Sept', 8: 'Huit', 9: 'Neuf', 10: 'Dix', 12: 'Douze', 14: 'Quatorze' };
const s = (t: number): number => Math.round(t / TPS);

function textes(v: unknown, out: string[] = [], vus = new Set<unknown>()): string[] {
  if (typeof v === 'string') out.push(v);
  else if (v && typeof v === 'object' && !vus.has(v)) { vus.add(v); for (const x of Object.values(v as Record<string, unknown>)) textes(x, out, vus); }
  return out;
}

describe('textes de la nuit liés à leurs constantes', () => {
  it('Perchoir : la fiche donne ponte, coût et nichée réels', () => {
    const p = ORGANS.perchoir;
    const ligne = organFacts('perchoir').find(([k]) => k === 'Éclosion')![1];
    expect(ligne).toContain('toutes les ' + s(p.spawnTicks!) + ' s');
    expect(ligne).toContain(String(p.spawnCost!.biomasse));
    expect(ligne).toContain(p.brood + ' créatures');
    expect(p.spawn).toBe('noctule');
    expect(p.spawnCost).toEqual(CREATURES.noctule.cost);
  });
  it('Noctule : le plafond écrit en toutes lettres est le plafond réel, et le Perchoir tempéré le dit', () => {
    const n = CREATURES.noctule;
    expect(n.desc).toContain(MOTS[n.cap!] + ' au plus');
    const note = textes(NOUVEAUTES).find((t) => t.includes('Perchoir est tempéré')); // la note peut sortir de la liste des nouveautés
    if (note) expect(note.toLowerCase()).toContain(MOTS[n.cap!].toLowerCase() + ' noctules au plus');
  });
  it('Fanal : portée, recharge et limite de la description', () => {
    const d = ORGANS.fanal.desc;
    expect(d).toContain('à moins de ' + FANAL.rayon + ' tuiles');
    expect(d).toContain(s(FANAL.calme) + ' secondes');
    expect(d).toContain(FANAL.cap + ' au plus');
    expect(conseilFanal()).toContain('à moins de ' + FANAL.rayon + ' tuiles');
    const nouveau = textes(NOUVEAUTES).find((t) => t.includes('Nouvel organe de défense au stade 3')); // la note peut sortir de la liste des nouveautés
    if (nouveau) expect(nouveau).toContain('à ' + FANAL.rayon + ' tuiles');
    if (nouveau) expect(nouveau).toContain(s(FANAL.calme) + ' secondes');
    const lim = organFacts('fanal').find(([k]) => k === 'Limite')![1];
    expect(lim).toContain(FANAL.cap + ' fanaux');
  });
  it('Éclipse : durée et annonce des messages, minutes possibles du Codex', () => {
    expect(eclipseAnnonceJournal(ECLIPSE.annonce / TPS)).toContain('pendant ' + s(ECLIPSE.duree) + ' s');
    expect(s(ECLIPSE.duree)).toBe(60);
    expect(CONSEIL_ECLIPSE).toContain('au bout d’une minute');
    const nouv = textes(NOUVEAUTES).find((t) => t.includes('annoncée 30 secondes')); // la note peut sortir de la liste des nouveautés
    if (nouv) expect(nouv).toContain('annoncée ' + s(ECLIPSE.annonce) + ' secondes');
    if (nouv) expect(nouv).toContain('pendant une minute');
    expect(minutesEclipse()).toBe('8e, la 16e ou la 24');
  });
  it('Fusée et Brouilleur : les fiches humaines existent et les tireurs sont ceux de la description', () => {
    expect(HUMANS.soldat.fusee).toBe(true);
    expect(HUMANS.lancefilets.fusee).toBe(true);
    expect(HUMANS.soldat.desc).toContain('fusée éclairante');
    expect(CREATURES.noctule.desc).toContain('fusées éclairantes');
    expect(ORGANS.perchoir.desc).toContain('fusées éclairantes');
    expect(FUSEE.planete).toBe(2);
    expect(BROUILLEUR.planete).toBe(5);
    const nouv = textes(NOUVEAUTES).find((t) => t.includes('Nouvel ennemi dès la planète')); // la note peut sortir de la liste des nouveautés
    if (nouv) expect(nouv).toContain('dès la planète ' + BROUILLEUR.planete + ' (assaut ' + HUMANS.brouilleur.fromWave + ')');
  });
  it('Caverne de cristal : bonus de bastion de la description', () => {
    for (const b of BIOMES) {
      const bh = b.regles?.bastionHp;
      if (bh === undefined || b.desc.indexOf('bastions') < 0) continue;
      expect(b.desc, b.id).toContain(Math.round((bh - 1) * 100) + ' %');
    }
    const c = BIOMES.find((b) => b.id === 'cristal')!;
    expect(c.desc).toContain('10 % plus solides');
    const nouv = textes(NOUVEAUTES).find((t) => t.includes('planète 17 et ses multiples'));
    if (nouv) expect(nouv).toBeDefined();
  });
  it('hauts faits de la nuit : les seuils affichés sont les seuils réels', () => {
    const h = (id: string): string => HAUTS_FAITS.find((x) => x.id === id)!.description;
    expect(h('chasse-de-nuit')).toContain(String(HAUTS_FAITS_NEUFS.noctuleTues));
    expect(h('ombre-mortelle')).toContain(String(HAUTS_FAITS_NEUFS.noctuleOmbre));
    expect(h('aube-au-complet')).toContain(String(HAUTS_FAITS_NEUFS.nuitNoctules));
    expect(h('grande-nichee')).toContain(String(HAUTS_FAITS_NEUFS.noctuleEclos));
    expect(h('derniere-lueur')).toContain(String(HAUTS_FAITS_NEUFS.tireursEteints));
    expect(h('piege-a-lumiere')).toContain(String(HAUTS_FAITS_NEUFS.fanalTues));
    // une nuit intacte doit rester possible avec le plafond du Perchoir
    expect(HAUTS_FAITS_NEUFS.nuitNoctules).toBeLessThanOrEqual(CREATURES.noctule.cap!);
    expect(NOCTULE.ebloui).toBeGreaterThan(0);
  });
  it('vocabulaire : « tuiles » et non « cases » dans les contenus affichés', () => {
    const fautes = textes(content).filter((t) => /\bcases?\b/i.test(t));
    expect(fautes).toEqual([]);
    for (const id of ['perchoir', 'fanal'] as const) for (const [, v] of organFacts(id)) expect(v).not.toMatch(/\bcases?\b/i);
  });
});
