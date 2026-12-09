/**
 * Reine des tempêtes côté interface : libellé du bouton « Cyclone » (fiche du Cocon royal et pastille de l'écran), lignes de
 * l'infobulle, texte de la barre de confirmation de la visée, annonce et conseil. Logique pure et textes, sans DOM ; l'état
 * (visée en cours, tuile choisie) vit dans app.ts.
 */
import { gesteVerbe } from './geste';
import { TEMPETE } from '../content/content';
import { planCyclone, rechargeCyclone, reineTempete } from '../sim/tempete';
import type { GameState, Organ, Pt } from '../sim/types';
import { TPS } from '../sim/types';

/** Libellé du bouton (lancer le Cyclone). */
export const LIBELLE_CYCLONE = 'Cyclone';

/** Bouton de la fiche du Cocon royal : présent tant qu'une Reine des tempêtes vit. */
export function libelleCyclone(state: GameState, o: Organ): string | undefined {
  if (o.type !== 'cocon_royal' || o.building > 0) return undefined;
  const c = reineTempete(state);
  if (c === undefined) return undefined;
  const r = rechargeCyclone(c);
  return r > 0 ? LIBELLE_CYCLONE + ' (' + r + ' s)' : LIBELLE_CYCLONE;
}

/** Pastille de l'écran : état du Cyclone tant qu'une Reine vit (null sinon). `pct` : part de la recharge faite, 0 à 100. */
export function pastilleCyclone(state: GameState): { label: string; etat: 'pret' | 'actif' | 'recupere'; pct: number; raison: string } | null {
  const c = reineTempete(state);
  if (c === undefined || state.gameOver) return null;
  const C = TEMPETE.cyclone;
  if (c.tp?.cy !== undefined) return { label: LIBELLE_CYCLONE + ' en cours', etat: 'actif', pct: 100, raison: 'Le Cyclone balaie le terrain.' };
  const r = rechargeCyclone(c);
  if (r > 0) {
    return {
      label: LIBELLE_CYCLONE + ' ' + r + ' s', etat: 'recupere', pct: Math.round(100 * (1 - Math.min(1, c.cooldown / C.recharge))),
      raison: 'Le Cyclone se recharge : encore ' + r + ' s. Pendant ce temps, la Reine des tempêtes encaisse moins bien.',
    };
  }
  return { label: LIBELLE_CYCLONE, etat: 'pret', pct: 100, raison: 'Lance le Cyclone de la Reine des tempêtes : ' + gesteVerbe() + ', puis vise une direction.' };
}

/** Lignes de l'infobulle du Cocon royal quand il couve la Reine ou qu'elle vit. */
export function lignesTempete(state: GameState, o: Organ): { t: string; cls?: string }[] {
  const out: { t: string; cls?: string }[] = [];
  if (o.type !== 'cocon_royal' || o.building > 0) return out;
  const c = reineTempete(state);
  if (c === undefined) {
    if (o.hatch === 'tempete' && o.couve === true && o.cooldown > 0) out.push({ t: 'La Reine des tempêtes couve : encore ' + Math.ceil(o.cooldown / TPS / 10) * 10 + ' s avant l’éclosion', cls: 'vx-tip-ok' });
    return out;
  }
  out.push({ t: 'Reine des tempêtes : ' + Math.max(0, Math.ceil(c.hp)) + ' / ' + Math.ceil(c.maxHp), cls: 'vx-tip-ok' });
  const r = rechargeCyclone(c);
  if (r > 0) out.push({ t: 'Cyclone : recharge ' + r + ' s (elle encaisse moins bien)', cls: 'vx-tip-dim' });
  else out.push({ t: 'Cyclone prêt : ' + gesteVerbe() + ' « ' + LIBELLE_CYCLONE + ' » puis une direction', cls: 'vx-tip-dim' });
  return out;
}

/** La barre de confirmation de la visée : consigne tant qu'aucune tuile n'est choisie, puis raison d'un refus ou départ. */
export function barreCyclone(state: GameState, to: Pt | null): { text: string; ok: boolean; action: string } {
  const C = TEMPETE.cyclone;
  if (to === null) {
    const c = reineTempete(state);
    if (c !== undefined && c.cooldown > 0) return { text: 'Le Cyclone se recharge : encore ' + rechargeCyclone(c) + ' s.', ok: false, action: LIBELLE_CYCLONE };
    return { text: gesteVerbe(true) + ' une tuile : le Cyclone part de la Reine dans cette direction.', ok: false, action: LIBELLE_CYCLONE };
  }
  const p = planCyclone(state, to.x, to.y);
  if (!p.ok) return { text: p.reason || 'Le Cyclone ne peut pas partir.', ok: false, action: LIBELLE_CYCLONE };
  return { text: 'Le Cyclone balaie ' + C.longueur + ' tuiles et projette les humains. Recharge de ' + Math.round(C.recharge / TPS) + ' s.', ok: true, action: LIBELLE_CYCLONE };
}

/** Annonce de l'éclosion. */
export function annonceTempete(): string {
  return 'La Reine des tempêtes vient d’éclore : une tempête la suit sur ' + TEMPETE.rayon + ' tuiles, ses éclairs sautent d’un humain à l’autre et tes défenses y tirent plus vite.';
}

/** Conseil donné quand elle éclôt. */
export function conseilTempete(): string {
  return 'La Reine des tempêtes commande la météo. ' + gesteVerbe(true) + ' la pastille « ' + LIBELLE_CYCLONE + ' » (ou le bouton de la fiche du Cocon royal), puis vise : le tourbillon balaie une ligne, soulève les humains et les projette. Il se recharge ' + Math.round(TEMPETE.cyclone.recharge / TPS) + ' s, et pendant ce temps elle encaisse moins bien. Pendant un orage ses éclairs frappent deux fois plus fort, en blizzard ils gèlent, sur le volcan ils brûlent.';
}
