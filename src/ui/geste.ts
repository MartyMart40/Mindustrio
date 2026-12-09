/**
 * Le verbe du geste de pointage : « clique » à la souris, « touche » au doigt.
 * Tout texte affiché qui demande de viser quelque chose passe par ici : on ne lit que le geste que le joueur fait.
 * Les « touche K » ou « touche Échap » du clavier sont un nom et ne passent pas par ici.
 */
import { isCoarse } from './confort';

/** « touche » au doigt, « clique » à la souris ; majuscule initiale si `maj`. `coarse` force le pointeur (sinon celui du système). */
export function gesteVerbe(maj = false, coarse: boolean = isCoarse()): string {
  const v = coarse ? 'touche' : 'clique';
  return maj ? v.charAt(0).toUpperCase() + v.slice(1) : v;
}

const AUTRES = {
  inf: ['cliquer', 'toucher'],
  nom: ['clic', 'toucher'],
  ger: ['cliquant', 'touchant'],
} as const;

/** Les autres formes du geste : infinitif (« toucher pour le détail »), nom (« à chaque toucher ») et gérondif (« en touchant la carte »). */
export function gesteMot(forme: keyof typeof AUTRES, coarse: boolean = isCoarse()): string {
  return AUTRES[forme][coarse ? 1 : 0];
}

/** « retouche » au doigt, « reclique » à la souris. */
export function regesteVerbe(maj = false, coarse: boolean = isCoarse()): string {
  return (maj ? 'Re' : 're') + (coarse ? 'touche' : 'clique');
}
