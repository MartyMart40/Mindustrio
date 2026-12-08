// Chronométrage robuste pour les tests de performance.
// 1) On mesure le temps CPU du processus (process.cpuUsage) et non l’horloge murale : quand la
//    machine est chargée, le système coupe le processus en tranches et l’horloge compte aussi
//    les tranches des autres, pas le temps CPU. Les tests de perf sont donc insensibles à
//    l’ordonnancement (suite en parallèle, autres processus).
// 2) On garde la MEILLEURE de plusieurs séries : la charge (caches, GC, hyperthreading) ne fait
//    que ralentir, jamais accélérer. Une vraie régression (x2 ou plus) fait échouer toutes les
//    séries ; un accident n’en gâche que quelques-unes. On s’arrête dès qu’une série tient le
//    seuil, donc c’est rapide quand tout va bien.

/** Temps CPU (utilisateur + système) du processus, en ms. */
export function cpuMs(): number {
  // (pas de types node dans ce projet : accès via globalThis)
  const u = (globalThis as unknown as { process: { cpuUsage(): { user: number; system: number } } }).process.cpuUsage();
  return (u.user + u.system) / 1000;
}

/** Coût CPU en ms par opération : meilleure série parmi `series`, arrêt dès que `seuil` est tenu. */
export function meilleurParOp(serie: () => void, ops: number, seuil: number, series = 9): number {
  let best = Infinity;
  for (let i = 0; i < series; i++) {
    const c0 = cpuMs();
    serie();
    best = Math.min(best, (cpuMs() - c0) / ops);
    if (best < seuil) break;
  }
  return best;
}
