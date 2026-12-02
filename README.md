# Voracine

Jeu d'usine et de défense en 2D, jouable dans le navigateur. Tu es le cerveau-mère
d'une race alien : fais pousser tes tentacules, dévore la planète, évolue, et tiens
bon contre les humains.

- `npm install`
- `npm run dev` : lancer le jeu en développement
- `npm test` : tests de la simulation
- `npm run build` : produire `dist/voracine.html`, un seul fichier autonome

Le plan de match est dans [PLAN.md](PLAN.md).

Les nouveautés affichées au joueur sont dans `src/ui/nouveautes.ts` : une entrée
en tête à chaque mise à jour publiée.
