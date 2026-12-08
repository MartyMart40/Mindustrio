/**
 * Recherche du Codex : logique pure (sans DOM) pour filtrer les fiches par nom.
 * Insensible à la casse et aux accents : « epine », « ÉPINE » et « Épine » se valent.
 */

/** Minuscules, sans accents, apostrophes et espaces insécables unifiés, ligatures dépliées. */
export function normaliser(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .replace(/[’‘`]/g, "'")
    .replace(/[  ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Vrai si tous les mots de la requête se retrouvent dans le nom (requête vide : tout passe). */
export function correspond(nom: string, requete: string): boolean {
  const q = normaliser(requete);
  if (q === '') return true;
  const n = normaliser(nom);
  return q.split(' ').every((mot) => n.includes(mot));
}

/** Garde les éléments dont le nom correspond, dans l'ordre d'origine. */
export function filtrer<T>(items: readonly T[], requete: string, nom: (t: T) => string): T[] {
  return items.filter((t) => correspond(nom(t), requete));
}
