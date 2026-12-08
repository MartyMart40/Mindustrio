/**
 * Le Codex dit la vérité : on construit la page entière (faux DOM) et on relit ses fiches contre les données réelles de
 * content.ts (PV, dégâts, coûts, cadences, portées, recettes, stades), puis contre les règles de la simulation quand
 * un texte les résume (assauts de boss, antiaérien, couvaison). Aucun élément jouable ne doit être sans fiche.
 */
import { beforeAll, afterAll, describe, expect, it } from 'vitest';
import {
  ANNULATION, BIOMES, BOONS, BOSS, CARACTERES, CONVOI, CREATURES, EVOLUTIONS, GENES, HUMANS, ITEMS, ITEM_ORDER, KRAKEN, MEDUSE, METEO,
  NUEEMERE, ORGANS, ORGAN_ORDER, OUTPOST, POSTURES, POSTURE_ORDER, RECIPES, SERPENT, SITES, STAGE_NAMES, TEMPETE, humanHitsAir,
} from '../../src/content/content';
import { assautsBoss, buildCodex, prixEclosion, vitesseTexte } from '../../src/ui/codex';
import { listeBestiaire } from '../../src/ui/bestiaire';
import { PEINTURE_ARME_MS, PEINTURE_MAX } from '../../src/ui/rapide';
import { brainSize } from '../../src/render/brain';
import { bossOf, ZEPPELIN_STADE } from '../../src/sim/waves';
import { costWords } from '../../src/ui/widgets';
import { fmt, num } from '../../src/ui/dom';
import { TPS } from '../../src/sim/types';
import type { CreatureId, HumanId, ItemId, OrganId } from '../../src/sim/types';
import { FauxEl, installerFauxDom } from './fauxDom';

interface Entree { nom: string; tag: string; el: FauxEl; desc: string; lignes: Map<string, string>; cout: string }
interface Section { titre: string; entrees: Map<string, Entree>; lignes: Map<string, string>; texte: string }

const norm = (s: string): string => s.replace(/[  ]/g, ' ');

function descendants(e: FauxEl, sortie: FauxEl[] = []): FauxEl[] {
  for (const c of e.children) { sortie.push(c); descendants(c, sortie); }
  return sortie;
}

function lignesDe(e: FauxEl): Map<string, string> {
  const m = new Map<string, string>();
  for (const dl of descendants(e).filter((x) => x.tagName === 'DL')) {
    for (let i = 0; i + 1 < dl.children.length; i += 2) m.set(dl.children[i].textContent, norm(dl.children[i + 1].textContent));
  }
  return m;
}

function lirePage(): Map<string, Section> {
  const body = new FauxEl('div'), nav = new FauxEl('div');
  buildCodex(nav as never, body as never);
  const out = new Map<string, Section>();
  for (const sec of body.children.filter((c) => c.tagName === 'SECTION')) {
    const entrees = new Map<string, Entree>();
    for (const el of descendants(sec).filter((x) => x.aClasse('vx-cx-entry'))) {
      const corps = el.children.find((c) => c.aClasse('vx-cx-body')) as FauxEl;
      const tete = corps.children[0];
      const nom = tete.children[0].textContent;
      const desc = descendants(corps).filter((x) => x.aClasse('vx-cx-desc')).map((x) => norm(x.textContent)).join(' ');
      const cout = descendants(corps).filter((x) => x.aClasse('vx-cx-cost')).map((x) => norm(x.textContent)).join(' ');
      entrees.set(nom, { nom, tag: norm(tete.children[1]?.textContent ?? ''), el, desc, lignes: lignesDe(corps), cout });
    }
    out.set(sec.children[0].textContent, { titre: sec.children[0].textContent, entrees, lignes: lignesDe(sec), texte: norm(sec.textContent) });
  }
  return out;
}

let page: Map<string, Section>;
let retirer: () => void;
beforeAll(() => { retirer = installerFauxDom(); page = lirePage(); });
afterAll(() => { retirer(); });

const sec = (ticks: number): string => num(ticks / TPS, 1) + ' s';
const entree = (section: string, nom: string): Entree => {
  const e = page.get(section)?.entrees.get(nom);
  expect(e, section + ' : fiche « ' + nom + ' » manquante').toBeDefined();
  return e as Entree;
};
const ligne = (e: Entree, cle: string): string => {
  const v = e.lignes.get(cle);
  expect(v, e.nom + ' : ligne « ' + cle + ' » manquante').toBeDefined();
  return v as string;
};

describe('Codex : aucune fiche manquante', () => {
  it('les sections attendues existent', () => {
    for (const t of ['Matières', 'Organes', 'Recettes des glandes', 'Stades du cerveau', 'Humains', 'Tes créatures', 'Postures et éclosions', 'Météo, biomes et colonies', 'Sites de la carte']) {
      expect(page.has(t), t).toBe(true);
    }
  });

  it('chaque matière a sa fiche avec une origine', () => {
    expect(Object.keys(ITEMS).sort()).toEqual([...ITEM_ORDER].sort());
    for (const id of ITEM_ORDER) {
      const e = entree('Matières', ITEMS[id].name);
      expect(e.desc, id).toBe(ITEMS[id].desc);
      expect(e.lignes.has('Vient de'), id + ' sans origine').toBe(true);
    }
  });

  it('chaque organe est dans l’ordre du Codex et a sa fiche, son stade et son coût', () => {
    expect(Object.keys(ORGANS).sort()).toEqual([...ORGAN_ORDER].sort());
    for (const id of ORGAN_ORDER) {
      const d = ORGANS[id];
      const e = entree('Organes', d.name);
      expect(e.tag, id).toBe('Stade ' + d.stage + ', ' + STAGE_NAMES[d.stage]);
      expect(e.desc, id).toBe(d.desc);
      expect(e.el.dataset.organ, id).toBe(id);
      for (const it of ITEM_ORDER) if (d.cost[it]) expect(e.cout, id + ' coût ' + it).toContain(fmt(Math.ceil(d.cost[it] as number)));
    }
  });

  it('chaque créature et chaque humain a sa fiche (ancre du bestiaire comprise)', () => {
    for (const id of Object.keys(CREATURES) as CreatureId[]) entree('Tes créatures', CREATURES[id].name);
    for (const id of Object.keys(HUMANS) as HumanId[]) entree('Humains', HUMANS[id].name);
    entree('Humains', 'Avant-poste');
    const ancres = new Set<string>();
    for (const s of page.values()) for (const e of s.entrees.values()) if (e.el.dataset.bestiaire) ancres.add(e.el.dataset.bestiaire);
    for (const f of listeBestiaire()) expect(ancres.has(f.cle), 'vignette du bestiaire sans fiche : ' + f.cle).toBe(true);
  });

  it('chaque météo, biome à règle, site, relique, colonie et gène à règle a sa fiche', () => {
    for (const id of Object.keys(METEO) as (keyof typeof METEO)[]) {
      const e = entree('Météo, biomes et colonies', METEO[id].name);
      expect(e.tag).toBe('Dure ' + Math.round(METEO[id].duree / TPS) + ' s');
      expect(e.desc).toBe(METEO[id].desc);
    }
    for (const b of BIOMES) if (b.regles?.nom) entree('Météo, biomes et colonies', b.name);
    const meteo = page.get('Météo, biomes et colonies') as Section;
    for (const c of CARACTERES) expect(meteo.lignes.get(c.name), c.id).toBe(c.desc);
    for (const g of GENES) if (g.regle) expect(meteo.lignes.get(g.name), g.id).toContain(g.regle);
    for (const k of Object.keys(SITES) as (keyof typeof SITES)[]) entree('Sites de la carte', SITES[k].name);
    const sites = page.get('Sites de la carte') as Section;
    for (const id of Object.keys(BOONS)) expect(sites.lignes.get(BOONS[id].name), id).toBe(BOONS[id].desc);
  });

  it('chaque posture, recette, stade et évolution est présent', () => {
    const postures = (page.get('Postures et éclosions') as Section).lignes;
    for (const id of POSTURE_ORDER) expect(postures.get(POSTURES[id].name), id).toBe(POSTURES[id].desc);
    const recettes = (page.get('Recettes des glandes') as Section).texte;
    for (const r of RECIPES) for (const id of Object.keys(r.in) as ItemId[]) expect(recettes, ITEMS[r.out].name + ' / ' + id).toContain((r.in[id] as number) + ' ' + ITEMS[id].name.toLowerCase());
    for (let n = 1; n < STAGE_NAMES.length; n++) entree('Stades du cerveau', 'Stade ' + n + ', ' + STAGE_NAMES[n]);
    const toutes = ['Stades du cerveau', 'Évolutions des bibittes', 'Voies d’évolution'].map((t) => (page.get(t) as Section).texte).join(' ');
    for (const ev of EVOLUTIONS) expect(toutes, 'évolution absente du Codex : ' + ev.id).toContain(ev.name);
  });

  it('aucun texte affiché ne contient de tiret long, de « cases », d’apostrophe droite ni de valeur vide', () => {
    for (const s of page.values()) {
      const t = s.texte;
      expect(t, s.titre).not.toMatch(/[—–]/);
      expect(t, s.titre).not.toMatch(/\bcases?\b/i);
      expect(t, s.titre).not.toMatch(/'/);
      expect(t, s.titre).not.toMatch(/undefined|NaN|Infinity|\[object|\bnull\b/);
    }
  });
});

describe('Codex : les chiffres viennent des données', () => {
  it('organes : solidité, pousse, attaque et éclosion', () => {
    for (const id of ORGAN_ORDER) {
      const d = ORGANS[id];
      const e = entree('Organes', d.name);
      expect(ligne(e, 'Solidité'), id).toBe(num(d.hp) + ' points de vie, pousse en ' + sec(d.buildTicks));
      if (d.range && d.damage && d.cooldown) {
        const a = ligne(e, 'Attaque');
        expect(a, id).toContain(d.damage + ' dégâts toutes les ' + sec(d.cooldown));
        expect(a, id).toContain('portée ' + num(d.range) + ' tuiles');
      }
      if (d.spawn) {
        const l = ligne(e, 'Éclosion');
        expect(l, id).toContain('toutes les ' + sec(d.spawnTicks ?? 0));
        if (d.spawnCost) expect(l, id).toContain(costWords(d.spawnCost));
      }
      if (d.ammo) expect(e.lignes.get(d.range ? 'Par tir' : 'Par paquet'), id).toBe(costWords(d.ammo));
    }
  });

  it('humains : vie, attaque, déplacement, récompense de boss', () => {
    for (const id of Object.keys(HUMANS) as HumanId[]) {
      const d = HUMANS[id];
      const e = entree('Humains', d.name);
      expect(ligne(e, 'Vie'), id).toBe(num(d.hp));
      if (id === 'camion') { expect(ligne(e, 'Déplacement'), id).toContain(num(CONVOI.speed) + ' tuiles par seconde'); continue; }
      if (d.damage > 0) {
        const a = ligne(e, 'Attaque');
        expect(a, id).toContain(d.damage + ' dégâts toutes les ' + sec(d.cooldown));
        expect(a, id).toContain('portée ' + num(d.range) + ' tuile');
      }
      expect(ligne(e, 'Déplacement'), id).toContain(vitesseTexte(d.speed));
      if (d.boss === true) expect(ligne(e, 'Récompense'), id).toContain(costWords(BOSS.reward[id as 'mecha' | 'croiseur' | 'zeppelin']));
      expect(ligne(e, 'Tire sur les volants').startsWith(humanHitsAir(d) ? 'oui' : 'non'), id).toBe(true);
    }
    for (const id of Object.keys(HUMANS) as HumanId[]) if (HUMANS[id].boss === true) expect(BOSS.reward[id as 'mecha'], 'récompense de ' + id).toBeDefined();
    const ap = entree('Humains', 'Avant-poste');
    expect(ligne(ap, 'Vie')).toBe(num(OUTPOST.hp) + ', plus ' + num(OUTPOST.hpPerLevel) + ' par niveau');
    expect(ligne(ap, 'Butin')).toBe(costWords(OUTPOST.loot));
  });

  it('créatures : vie, attaque, déplacement, entretien et prix d’éclosion (celui que la simulation paie)', () => {
    for (const id of Object.keys(CREATURES) as CreatureId[]) {
      const d = CREATURES[id];
      const e = entree('Tes créatures', d.name);
      expect(ligne(e, 'Vie'), id).toBe(num(d.hp));
      if (d.damage > 0 && !d.kamikaze && !d.bombardier && !d.celeste && !d.kraken && !d.nueemere && !d.tempete && !d.serpent) {
        expect(ligne(e, 'Attaque'), id).toContain(d.damage + (d.damage > 1 ? ' dégâts' : ' dégât') + ' toutes les ' + sec(d.cooldown));
      }
      if (!d.kraken) expect(ligne(e, 'Déplacement'), id).toContain(vitesseTexte(d.speed));
      const prix = prixEclosion(id);
      if (prix) expect(ligne(e, 'Prix d’une éclosion'), id).toBe(costWords(prix));
      else expect(e.lignes.has('Prix d’une éclosion'), id).toBe(false);
    }
  });

  it('le prix affiché d’une éclosion ne diffère jamais de celui de la créature quand les deux existent', () => {
    for (const id of Object.keys(CREATURES) as CreatureId[]) {
      const c = CREATURES[id].cost;
      const p = prixEclosion(id);
      if (c && p) expect(costWords(p), id).toBe(costWords(c));
    }
    // une créature d’organe sans prix propre (le broyeur) montre le prix de son organe
    expect(prixEclosion('broyeur')).toEqual(ORGANS.matrice.spawnCost);
  });

  it('méduse-sentinelle : le ralentissement vient de la piqûre de la nuée, avec sa durée', () => {
    const f = ligne(entree('Organes', ORGANS.meduse.name), 'Filaments');
    expect(f).toContain('ralentissent de ' + Math.round((CREATURES.moucheron.sting?.slow ?? 0) * 100) + ' % pendant ' + sec(MEDUSE.slow));
  });
});

describe('Codex : les phrases qui résument une règle de la simulation', () => {
  it('assauts des boss : la fiche, la règle clé et l’étiquette suivent bossOf', () => {
    expect(assautsBoss('mecha', 1, 3)).toEqual([30, 50, 70]);
    expect(assautsBoss('croiseur', 1, 2)).toEqual([20, 40]);
    expect(assautsBoss('zeppelin', BOSS.zeppelinPlanet, 3)).toEqual([35, 55, 75]);
    for (const n of assautsBoss('croiseur', BOSS.croiseurPlanet, 8)) expect(bossOf(BOSS.croiseurPlanet, n)).toBe('croiseur');
    expect(entree('Humains', HUMANS.mecha.name).tag).toBe('BOSS, le premier à l’assaut qui suit l’arrivée au stade 4, puis aux assauts 30, 50…');
    expect(entree('Humains', HUMANS.croiseur.name).tag).toBe('BOSS, assauts 20, 40… (et 15, 35… dès la planète ' + BOSS.croiseurPlanet + ')');
    expect(entree('Humains', HUMANS.zeppelin.name).tag).toBe('BOSS, dès la planète ' + BOSS.zeppelinPlanet + ', assauts 35, 55, 75… (en alternance avec le Croiseur)');
    const regles = (page.get('Règles clés') as Section | undefined)?.texte ?? '';
    expect(regles).toContain('Tous les ' + BOSS.every + ' assauts');
    expect(regles).toContain('un Croiseur aérien aux assauts 20, 40, un Mécha-goliath aux assauts 30, 50.');
    expect(regles).toContain('Le premier Mécha-goliath vient plus tôt, à l’assaut qui suit ton arrivée au stade 4 (l’assaut 10 est un assaut ordinaire).');
  });

  it('le titan vient dès l’assaut 2 x BOSS.every (le premier assaut de boss qui lui garde une place)', () => {
    expect(entree('Humains', HUMANS.titan.name).tag).toContain('dès l’assaut ' + 2 * BOSS.every);
  });

  it('antiaérien : la fiche des volants et des créatures volantes cite exactement les humains qui tirent en l’air', () => {
    const vise = (Object.keys(HUMANS) as HumanId[]).filter((k) => HUMANS[k].boss !== true && k !== 'camion' && HUMANS[k].damage > 0);
    const oui = vise.filter((k) => humanHitsAir(HUMANS[k])), non = vise.filter((k) => !humanHitsAir(HUMANS[k]));
    expect(oui.length).toBeGreaterThan(0);
    const l = ligne(entree('Tes créatures', CREATURES.libellule.name), 'Face aux humains');
    const [avant, apres] = l.split('), ni ');
    for (const k of oui) { expect(avant, k).toContain(HUMANS[k].name.toLowerCase()); expect(apres, k).not.toContain(HUMANS[k].name.toLowerCase()); }
    for (const k of non) expect(apres, k).toContain(HUMANS[k].name.toLowerCase());
    // les organes antiaériens du texte « vole » sont ceux des données
    const dep = ligne(entree('Humains', HUMANS.drone.name), 'Déplacement');
    for (const o of ORGAN_ORDER) {
      const air = ORGANS[o].hitsAir === true || ORGANS[o].sentinelle === true || ORGANS[o].vessie === true;
      expect(dep.includes(ORGANS[o].name.toLowerCase()), o).toBe(air);
    }
  });

  it('couvaison des méga-bibittes : attente de l’organe plus couvaison propre (ce que fait organs.ts)', () => {
    // la simulation pose l’éclosion initiale à spawnTicks quand il atteint 120 s, puis ajoute la couvaison
    expect(ORGANS.cocon_royal.spawnTicks).toBeGreaterThanOrEqual(120 * TPS);
    expect(ORGANS.abysse.spawnTicks).toBeGreaterThanOrEqual(120 * TPS);
    const min = (t: number, o: OrganId): string => num((t + (ORGANS[o].spawnTicks ?? 0)) / TPS / 60, 1);
    expect(ligne(entree('Tes créatures', CREATURES.serpent.name), 'Déblocage')).toContain('Couvaison de ' + min(SERPENT.couvaison, 'cocon_royal') + ' minutes');
    expect(ligne(entree('Tes créatures', CREATURES.tempete.name), 'Couvaison')).toContain(min(TEMPETE.couvaison, 'cocon_royal') + ' minutes de couvaison');
    expect(ligne(entree('Tes créatures', CREATURES.nueemere.name), 'Couvaison')).toContain(min(NUEEMERE.couvaison, 'cocon_royal') + ' minutes de couvaison');
    expect(ligne(entree('Tes créatures', CREATURES.kraken.name), 'Déblocage')).toContain('Couvaison de ' + min(KRAKEN.couvaison, 'abysse') + ' minutes');
    expect(ligne(entree('Organes', ORGANS.abysse.name), 'Le Kraken')).toContain('après ' + min(KRAKEN.couvaison, 'abysse') + ' minutes');
  });

  it('prix relatifs cités en toutes lettres : Kraken, puis Reine des tempêtes, puis Serpent, puis Nuée-mère', () => {
    const b = (id: CreatureId): number => (prixEclosion(id) as { biomasse: number }).biomasse;
    expect(b('kraken')).toBeLessThan(b('tempete'));
    expect(b('tempete')).toBeLessThan(b('serpent'));
    expect(b('serpent')).toBeLessThan(b('nueemere'));
    for (const id of ['serpent', 'kraken', 'portenuee'] as CreatureId[]) expect(b(id), id).toBeGreaterThanOrEqual(10000);
    expect(ORGANS.arbremonde.cost.biomasse ?? 0).toBeGreaterThanOrEqual(10000);
  });

  it('merveilles : « un seul par planète, réservé au stade N » dit vrai', () => {
    for (const id of ['arbremonde', 'arche', 'abysse'] as OrganId[]) {
      expect(ORGANS[id].merveille === true || ORGANS[id].abysse === true || ORGANS[id].arche === true, id + ' : la simulation doit limiter à un').toBe(true);
      const l = norm([...entree('Organes', ORGANS[id].name).lignes.values()].join(' '));
      expect(l, id).toContain('réservé' + (id === 'arche' ? 'e' : '') + ' au stade ' + ORGANS[id].stage);
    }
  });

  it('lance-ciel : il pousse dès le stade où le Zeppelin peut venir', () => {
    expect(ORGANS.lanceciel.stage).toBeLessThanOrEqual(ZEPPELIN_STADE);
  });

  it('nodule et nid : chacun décrit ce que son secteur fait vraiment', () => {
    expect(ligne(entree('Organes', ORGANS.nodule.name), 'Secteur')).toContain('pousse seul vers les ressources');
    expect(ligne(entree('Organes', ORGANS.nid.name), 'Secteur')).toContain('rebranchent');
    expect(ligne(entree('Organes', ORGANS.nid.name), 'Secteur')).not.toContain('pousse seul');
  });

  it('règle « seuls … se greffent sur un tentacule » : tous les organes greffés y sont', () => {
    const regle = (page.get('Règles clés') as Section | undefined)?.texte ?? '';
    for (const o of ORGAN_ORDER) if (ORGANS[o].place === 'ligne') expect(regle, o).toContain(ORGANS[o].name.toLowerCase());
  });

  it('gestes au téléphone : délai d’annulation et peinture en série lus dans les données', () => {
    const g = (page.get('Gestes au téléphone') as Section | undefined)?.texte ?? '';
    expect(g).toContain('Annuler rend tout pendant ' + num(ANNULATION.windowTicks / TPS) + ' s');
    expect(g).toContain('appuie ' + PEINTURE_ARME_MS + ' ms');
    expect(g).toContain('jusqu’à ' + PEINTURE_MAX + ' organes');
  });

  it('stades : le cerveau et les organes débloqués viennent des données', () => {
    for (let n = 1; n < STAGE_NAMES.length; n++) {
      const e = entree('Stades du cerveau', 'Stade ' + n + ', ' + STAGE_NAMES[n]);
      const sz = brainSize(n);
      if (sz) expect(ligne(e, 'Cerveau')).toContain(num(sz.hp) + ' points de vie');
      const organes = ligne(e, 'Organes');
      for (const o of ORGAN_ORDER) expect(organes.includes(ORGANS[o].name.toLowerCase()), 'stade ' + n + ' / ' + o).toBe(ORGANS[o].stage === n);
      // pas de promesse incomplète « Débloque … » : la ligne Organes dit tout
      expect(e.desc).not.toContain('Débloque');
    }
  });

  it('matières : chaque butin et chaque récompense chiffrés apparaissent dans l’origine de la matière', () => {
    for (const id of ITEM_ORDER) {
      const o = ligne(entree('Matières', ITEMS[id].name), 'Vient de');
      if (OUTPOST.loot[id]) expect(o, id).toContain('avant-poste');
      if (CONVOI.loot[id]) expect(o, id).toContain('camion');
      for (const b of ['mecha', 'croiseur', 'zeppelin'] as const) if (BOSS.reward[b][id]) expect(o, id + ' / ' + b).toContain(HUMANS[b].name);
    }
    expect(ligne(entree('Matières', ITEMS.biomasse.name), 'Vient de')).toContain(ORGANS.mycelium.name);
  });
});

describe('Valeurs de contenu citées en toutes lettres dans les textes des données', () => {
  it('descriptions des organes : distances, durées et nombres cités', () => {
    const FAN = ORGANS.fanal.desc;
    expect(FAN).toContain('moins de 9 tuiles');
    expect(FAN).toContain('20 secondes');
    expect(ORGANS.meduse.desc).toContain('9 tuiles');
    expect(ORGANS.abysse.desc).toContain('au moins ' + KRAKEN.lacMin + ' tuiles');
    expect(ORGANS.abysse.desc).toContain('huit tentacules');
    expect(KRAKEN.tentacules).toBe(8);
    expect(KRAKEN.rayonPose).toBe(3);
    expect(ORGANS.arbremonde.desc).toContain('deux minutes et demie');
    expect(ORGANS.arbremonde.buildTicks).toBe(150 * TPS);
    expect(ORGANS.arche.desc).toContain('trois minutes');
    expect(ORGANS.arche.buildTicks).toBe(180 * TPS);
    expect(ORGANS.ouvrieres.desc).toContain('trois ouvrières');
    expect(ORGANS.ouvrieres.desc).toContain('12 tuiles');
    expect(ORGANS.ruchevol.desc).toContain('25 tuiles');
    expect(ORGANS.vessie.desc).toContain('20 tuiles');
    expect(ORGANS.pont.desc).toContain('12 tuiles');
  });

  it('sites et reliques : durées, effectifs, pourcentages', () => {
    expect(SITES.relique.desc).toContain(Math.round(SITES.relique.captureTicks / TPS) + ' secondes');
    expect(SITES.cocon.desc).toContain(String(SITES.cocon.cost?.biomasse));
    expect(SITES.cocon.desc).toContain(Math.round(SITES.cocon.captureTicks / TPS / 60) + ' minutes');
    expect(SITES.antenne.desc).toContain('20 %');
    for (const [id, mod, part] of [['b_seve', 'absorbRate', '30 %'], ['b_nerf', 'growthSpeed', '25 %'], ['b_carapace', 'organHp', '25 %'], ['b_ponte', 'creatureDamage', '20 %'], ['b_digestion', 'plantRate', '50 %']] as const) {
      expect(BOONS[id].desc, id).toContain(part);
      expect(Math.round(((BOONS[id].mods as Record<string, number>)[mod]) * 100) + ' %', id).toBe(part);
    }
    expect(BOONS.b_nerf.mods?.roots).toBe(1);
    expect(BOONS.b_ichor.desc).toContain(String(BOONS.b_ichor.gain?.ichor));
  });

  it('évolutions : les pourcentages de la description sont ceux des effets', () => {
    const pct = (id: string, mod: string): string => {
      const e = EVOLUTIONS.find((x) => x.id === id);
      return Math.round(Math.abs(((e?.mods ?? {}) as Record<string, number>)[mod]) * 100) + ' %';
    };
    const desc = (id: string): string => (EVOLUTIONS.find((x) => x.id === id) as { desc: string }).desc;
    for (const [id, mod] of [
      ['pousse_rapide', 'growthSpeed'], ['peristaltisme', 'flowSpeed'], ['nodules_etendus', 'sector'], ['succion', 'absorbRate'], ['dards_longs', 'organRange'],
      ['carapace', 'organHp'], ['venin', 'organDamage'], ['meute', 'creatureHp'], ['couvees', 'brood'], ['metabolisme', 'upkeep'], ['voie_mycose', 'fungus'],
      ['voie_essaim', 'hatchCost'], ['voie_essaim', 'organDamage'], ['voie_bastion', 'fireRate'], ['voie_bastion', 'wallHp'], ['voie_bastion', 'creatureHp'],
      ['voie_predateur', 'upkeep'], ['voie_symbiose', 'stealth'], ['m_degats', 'organDamage'], ['m_solidite', 'organHp'], ['m_flux', 'flowSpeed'], ['m_meute', 'creatureHp'],
      ['cb_venin', 'venom'], ['cb_plaques', 'plates'], ['cb_ailes', 'wingSpeed'], ['cb_ailes', 'netShort'], ['cb_couvee', 'hatch'], ['cb_meute', 'packBonus'], ['m_offrande', 'brainHp'],
    ] as const) expect(desc(id), id + ' / ' + mod).toContain(pct(id, mod));
    expect(desc('voie_ronces')).toContain(String((EVOLUTIONS.find((x) => x.id === 'voie_ronces')?.mods as { thorns: number }).thorns));
  });

  it('colonies humaines : les pourcentages et fréquences de la description sont ceux des champs', () => {
    const c = (id: string) => CARACTERES.find((x) => x.id === id) as (typeof CARACTERES)[number];
    expect(c('forteresse').desc).toContain(Math.round(((c('forteresse').fortHp ?? 1) - 1) * 100) + ' %');
    expect(c('forteresse').desc).toContain(Math.round((1 - (c('forteresse').budget ?? 1)) * 100) + ' %');
    expect(c('guerilla').desc).toContain(Math.round((1 - (c('guerilla').budget ?? 1)) * 100) + ' %');
    expect(c('guerilla').desc).toContain(Math.round((1 - (c('guerilla').calm ?? 1)) * 100) + ' %');
    expect(c('aviation').fromWave?.drone).toBe(3);
    expect(c('blindes').fromWave?.marcheur).toBe(4);
  });

  it('météo : les pourcentages de la description sont ceux des effets', () => {
    expect(METEO.poussiere.desc).toContain(Math.round((1 - (METEO.poussiere.effets.range ?? 1)) * 100) + ' %');
    expect(METEO.miasmes.desc).toContain(Math.round((METEO.miasmes.effets.vision ?? 1) * 100) + ' %');
    expect(METEO.blizzard.desc).toContain(Math.round((1 - (METEO.blizzard.effets.humanSpeed ?? 1)) * 100) + ' %');
  });
});
