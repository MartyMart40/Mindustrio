/**
 * Compteur de modifications du tapis vivant (state.tapis) : tentacles.ts l'incrémente à chaque ajout, retrait ou
 * reconstruction. Hors de l'état et sans effet sur le jeu : il ne sert qu'à mémoriser « cette tuile n'était pas du
 * tapis » tant que rien n'a changé (voir tickWorld).
 */
export let tapisVersion = 0;
export function tapisChanged(): void { tapisVersion++; }
