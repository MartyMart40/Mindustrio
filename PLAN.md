# Voracine : plan de match

Jeu d'usine et de défense original, en 2D vue de dessus, jouable dans le navigateur.

**Tu es une race d'aliens qui débarque sur une planète pour la conquérir.** Tu es le
cerveau-mère. Tes tentacules se glissent dans le sol jusqu'aux gisements, absorbent
les minéraux et les ramènent vers toi. Plus tu te répands, plus les habitants de la
planète ripostent fort.

**Le principe reste celui d'un jeu d'usine et de défense** : extraire, transporter,
transformer, se défendre contre des vagues, s'étendre vers de nouveaux gisements,
sans fin. Seul l'habillage change : au lieu de robots et de machines, on incarne
l'envahisseur alien, et tout ce qu'on bâtit est vivant.

| Jeu d'usine classique | Ici |
|---|---|
| Noyau | Cerveau-mère |
| Foreuse + convoyeur | Tentacule (absorbe le gisement et transporte) |
| Répartiteur, trieur | Nœud, nœud trieur |
| Fonderie, assembleur | Digesteur, glande de synthèse |
| Tourelle, mur | Épine, paroi osseuse |
| Robots de transport | Spores porteuses |
| Robots constructeurs | Larves bâtisseuses |
| Téléporteur | Vortex |
| Arbre de recherche | Arbre d'évolution |
| Vagues d'ennemis | Assauts des habitants de la planète |

## 1. Décisions prises

| Sujet | Décision |
|---|---|
| Plateforme | Navigateur web, TypeScript |
| Visuel | 2D vue de dessus, grille carrée, formes dessinées par code (aucun fichier d'art), allure organique |
| Joueur | Caméra libre, pas de personnage. Tu es le cerveau-mère, qu'il faut protéger |
| Nom | Voracine (vorace + racine). Les bâtiments s'appellent des organes |
| Rôle | On est les envahisseurs. L'ennemi : des humains futuristes, dont cette planète n'est qu'une colonie |
| Croissance | Rien ne pousse sans consommer : arbres et faune donnent la biomasse, puis il faut trouver fer, or, méthane et ichor pour changer de stade |
| Créatures | Les couveuses font éclore des créatures entièrement autonomes, qui partent seules au combat |
| Durée | Sans fin. Environ 2 heures pour dominer une planète |
| Logistique de départ | Tentacules souterrains qui relient les gisements au cerveau-mère |
| Riposte | Niveau d'alerte (taille de l'infestation, gisements absorbés, force de frappe) + assauts par vagues |
| Expansion | Gisements finis qui s'épuisent, minéraux avancés seulement loin du départ |
| Défaite | Cerveau-mère détruit = partie finie, on recharge la dernière sauvegarde automatique |
| Multijoueur | Solo, mais simulation déterministe séparée de l'affichage (coop possible plus tard) |
| Progression | Arbre d'évolution payé en ressources, puis mutations répétables à coût croissant |
| Premier jalon | Boucle complète minimale (voir section 5) |

Choix par défaut, là où tu n'avais pas de préférence (faciles à changer) :
logistique avancée par spores porteuses, larves bâtisseuses et vortex ; bioénergie
simple au jalon 2 ; PC souris/clavier, en français, textes centralisés pour ajouter
l'anglais plus tard.

## 2. La boucle de jeu

1. **Se répandre** : faire pousser des tentacules depuis le cerveau-mère. Chaque tuile
   coûte de la biomasse : au début on dévore les arbres et la faune (chevreuils, vaches).
2. **Absorber** : un tentacule branché sur un gisement en aspire les minéraux, qui
   voyagent en pulsations jusqu'au cerveau-mère.
3. **Digérer** : des organes transforment les minéraux bruts en matières utiles.
4. **Évoluer** : les matières nourrissent le cerveau-mère et paient les mutations.
5. **Résister** : les habitants attaquent l'infestation. On la défend avec des
   organes de défense.
6. **S'étendre** : les gisements s'épuisent, les meilleurs minéraux sont plus loin.
   Chaque nouvelle zone absorbée fait monter l'alerte. La carte n'a pas de fin.

## 3. Systèmes

### Tentacules (le cœur du jeu)
- On trace un tentacule à la souris, de l'infestation vers une cible. Il **pousse**
  avec le temps et coûte de la biomasse par tuile : s'étendre loin est un vrai choix.
- Un bout de tentacule posé sur un gisement s'y **enracine** et l'absorbe tout seul.
  Pas besoin de foreuse séparée au début.
- Les minéraux remontent vers le cerveau-mère. Les tentacules se **ramifient** : un
  nœud relie plusieurs branches, avec un débit limité, donc il y a des goulots à gérer.
- Évolutions : tentacule épais (plus de débit), nœud trieur (envoie telle matière vers
  tel organe), tentacule blindé, tentacule qui passe sous l'eau ou la roche.
- Un tentacule coupé par l'ennemi isole tout ce qui est au bout. Protéger ses lignes
  devient aussi important que protéger le cerveau.

### Infestation
- Autour des tentacules et des organes, le sol se couvre de **tapis vivant**. Les
  organes ne se posent que sur le tapis. C'est ton territoire, visible d'un coup d'œil.
- Le pourcentage de planète couvert nourrit l'alerte.

### Organes (les bâtiments)
- **Digesteur** : transforme les minéraux bruts (équivalent d'une fonderie).
- **Glande de synthèse** : combine des matières selon des recettes.
- **Poche de réserve** : stockage local, tampon sur une ligne.
- Recettes définies dans des fichiers de données : ajouter une matière ou un organe
  = ajouter une entrée, sans toucher au code.

### Monde
- Planète infinie, générée par morceaux de 32 x 32 tuiles à partir d'une graine.
- Terrain : sol, roche, eau. Minéraux par anneaux de distance : communs près du point
  de chute, rares et riches au loin.
- Chaque gisement a une quantité finie, plus grosse avec la distance.

### Les habitants (l'ennemi)
- `alerte = surface infestée + gisements absorbés + force de frappe + mutations + temps`.
- Un assaut toutes les quelques minutes. Le budget de l'assaut suit l'alerte et
  « achète » des unités : plus d'alerte = plus d'unités et de nouveaux types.
- Escalade : miliciens, soldats, lance-flammes (brûlent le tapis), blindés,
  artillerie, aviation (ignore les défenses au sol), puis armes lourdes en fin de partie.
- Les assauts arrivent d'une direction annoncée. Ils visent le cerveau-mère et
  coupent les tentacules sur leur chemin.

### Défense
- Organes de défense : épine (tir de base), cracheur d'acide (zone), aiguillon
  antiaérien, paroi osseuse (mur). Les organes à projectiles doivent être nourris
  par tentacule.

### Matières et stades
- **Biomasse** (arbres, faune) : fait tout pousser. **Fer** : durcit les organes.
  **Or** : conducteur nerveux. **Méthane** : carburant des organes avancés.
  **Ichor** : la matière rare que la race traque d'un monde à l'autre.
- Stades du cerveau : Larve, Racine (il faut avoir trouvé du fer), Ganglion (de l'or),
  Cortex (du méthane et de l'ichor). Chaque stade débloque de nouveaux organes.
- Plus un tentacule voit passer de matière, plus il grossit (plus rapide, plus solide).

### Créatures
- Les couveuses font éclore des rampants avec de la biomasse. Par défaut : ils
  attaquent les humains proches, sinon les avant-postes, sinon se postent du côté
  d'où viendra le prochain assaut.
- Consigne sur la couveuse ou la matrice : choix de ce qui éclot et de la posture
  (Chasse, Garde, Patrouille des lignes, Assaut). Une créature blessée rentre se soigner.
- Deux créatures de plus : la cracheuse (crache de l'acide à distance) et le veilleur
  (traque les humains dangereux).

### Évolution
- Arbre en branches : tentacules, digestion, défense, énergie, propagation.
- Voies d'évolution : deux par stade, on en prend une et l'autre se ferme.
- Gènes d'essaimage : sept, chacun avec une règle en une phrase.
- Au bout de chaque branche, mutations répétables (débit, dégâts, vitesse de pousse,
  rendement d'absorption) dont le coût monte à chaque niveau.

### Technologies plus tardives
- **Spores porteuses** : créatures volantes qui transportent du stock d'un point A à
  un point B sans tentacule (équivalent des robots).
- **Larves bâtisseuses** : réparent et font repousser ce que l'ennemi détruit.
- **Vortex** : paire d'organes liés, transfert instantané sur toute distance, très
  coûteux en bioénergie (équivalent du téléporteur).
- **Cerveaux secondaires** : relais lointains qui raccourcissent les lignes.

### Presque infini
- Carte sans limite, mutations répétables, assauts sans plafond.
- Pour plus tard : une planète dominée, on envoie une portion du cerveau vers la
  suivante, plus dure, en gardant ses mutations. De planète en planète on se
  rapproche du monde d'origine des humains.

### Sauvegarde
- Automatique à intervalle et avant chaque assaut, dans le navigateur (IndexedDB).
  Export et import en fichier pour ne jamais perdre une partie.

## 4. Architecture technique

- **Vite + TypeScript**, rendu Canvas 2D par morceaux (WebGL seulement si les mesures
  le demandent).
- **Simulation séparée de l'affichage** : `src/sim` ne touche jamais au DOM. Pas fixe
  de 60 tics par seconde, hasard à graine. C'est ce qui rend possibles les tests
  automatiques, la vitesse réglable et le coop plus tard.
- **Tentacules en graphe** : le réseau est un graphe de nœuds et de segments avec
  débit, pas des milliers d'objets suivis un à un. Ça tient la route en fin de partie.
- **Contenu en données** : `src/content` (matières, recettes, organes, habitants,
  évolutions). Équilibrer = modifier des chiffres.
- **Tests** : Vitest sur la simulation, plus un test Playwright qui lance le jeu et
  joue quelques minutes en accéléré.
- **GitHub** : tout est poussé sur le dépôt. Actions GitHub pour les tests à chaque
  poussée, et publication sur GitHub Pages pour jouer par un simple lien.

```
src/
  sim/        monde, tentacules, organes, habitants, assauts, évolution
  content/    définitions (matières, recettes, organes, unités, arbre)
  render/     caméra, terrain, tapis vivant, tentacules, effets
  ui/         barre d'organes, infos, arbre d'évolution, alertes d'assaut
  save/       sérialisation, IndexedDB, export/import
  i18n/       textes français
```

## 5. Jalons

**Jalon 1 : boucle complète minimale (fait)**
Planète infinie, cerveau-mère, tentacules qui poussent, s'enracinent, grossissent et
se coupent, tapis vivant, faune à dévorer, fer et or, digesteur, épine, paroi,
couveuse et rampants autonomes, cracheur, aiguillon, humains (soldat, incinérateur,
drone, marcheur), avant-postes, alerte, assauts croissants avec répit et direction
annoncée, stades Larve à Cortex, mutations répétables, métabolisme, sauvegarde,
écran de défaite, mini-carte, objectifs guidés.

**Jalon 2 : profondeur (en grande partie fait, version 12)**
Matières composées (chitine, neurogel) fabriquées par des glandes de synthèse posées
sur les lignes, matrice et broyeurs, vortex, titan des assauts de boss, nouvelles
évolutions, tracés plus droits, sons, tactile, codex, panneau de production.

Ajouté depuis :
- **Contenu** : sites et paliers (migration des anciennes sauvegardes), doctrines,
  siège de la forteresse (bombarde, garnisons limitées, contre-attaque, appel à l'aide),
  voies d'évolution groupées par paire (une prise ferme l'autre, raison affichée),
  postures des créatures (Chasse, Garde, Patrouille des lignes, Assaut), cracheuse et
  veilleur, météo par biome avec badge, règles de biome, caractère de colonie,
  héritage d'une planète à l'autre, aperçu de la planète suivante à l'essaimage.
- **Interface téléphone** : messages plus calmes avec journal, jeu qui se met en pause
  pendant qu'on règle ou inspecte, rythme et proposition au toucher, fiche fixe
  (Suivant, Régler, Codex, Retirer, Consigne), « Mes organes », droit à l'erreur
  (annuler une pousse pendant 20 secondes, retrait d'un organe frais remboursé),
  guide de défense (épines sur la route, revenu, préavis d'assaut avec le compte),
  automatisation au doigt (bouton Fais-le du guide, remplacement seul, consigne pour toutes),
  plans à coller (copier un groupe d'organes, le coller ailleurs, Le même),
  réseau au doigt (bouton Gisement, Pousser ici, pastille Soucis).

Planètes 3 à 6 lissées en version 103 (PLANET_BUDGET_AJUST).

**Jalon 3 : logistique avancée (à venir)**
Spores porteuses, larves bâtisseuses, cerveaux secondaires, copier/coller de
constructions, statistiques détaillées.

**Jalon 4 : fin de jeu infinie (à venir)**
Domination de la planète puis départ vers la suivante en gardant ses mutations,
niveaux de difficulté, optimisation pour les très grosses infestations.

## 6. Organisation du travail (cerveau central + agents)

1. **Socle (moi, en premier)** : structure du projet, types partagés, boucle de
   simulation, format des données. C'est le contrat que tous respectent.
2. **Agents en parallèle**, chacun dans sa copie de travail, une fois le socle fixé :
   - Monde : génération, gisements.
   - Tentacules : pousse, graphe, débit, enracinement.
   - Organes et recettes.
   - Habitants : unités, déplacement, assauts, alerte.
   - Affichage et interface.
   - Sauvegarde et tests.
3. **Intégration (moi)** : fusion, essai du jeu réel dans un navigateur, revue de
   code, équilibrage, puis poussée sur GitHub.

**Règle de publication :** à chaque mise à jour publiée, ajouter une entrée en tête de `src/ui/nouveautes.ts` (version croissante, titre, date, points en français clair) ; le jeu l'affiche seul à la première ouverture.

## 7. Mes suggestions pour que ça aille mieux

1. **Le tentacule doit être un plaisir à tracer.** C'est le geste qu'on fait mille
   fois. Glisser la souris, voir le tracé et le coût avant de confirmer, puis le
   regarder pousser. C'est la priorité d'ergonomie du jalon 1.
2. **Faire du tentacule plus qu'un convoyeur déguisé.** Trois différences qui donnent
   une identité au jeu : il pousse avec le temps, il absorbe lui-même le gisement, et
   le couper isole tout ce qui est derrière.
3. **Un répit garanti après chaque assaut.** Si l'alerte ne fait que monter, c'est une
   course perdue d'avance. Une période calme laisse le temps de faire repousser.
4. **L'alerte doit récompenser l'efficacité.** Peser surtout les gisements absorbés
   et la force de frappe plutôt que la surface, sinon s'étendre devient une punition
   alors que c'est le but du jeu.
5. **Annoncer d'où vient l'assaut.** L'inconnu total pousse à tout murer en cercle.
   Une direction connue donne des décisions à prendre.
6. **Des habitants qui s'adaptent.** Beaucoup d'épines chez toi = plus d'artillerie
   chez eux. Beaucoup de parois = plus de lance-flammes. Ça empêche la stratégie
   unique qui gagne toujours.
7. **Vitesse réglable** (pause, x1, x2, x4), et pause pendant qu'on trace. Presque
   gratuit grâce au pas fixe.
8. **Mesurer la performance dès le départ**, avec un test de charge au jalon 1.
9. **Un monde inventé plutôt que la Terre.** Des habitants et une planète de notre
   cru évitent le malaise d'exterminer des humains réalistes, et laissent toute la
   liberté pour varier les planètes suivantes.
10. **Un nom à lui.** « Mindustrio » ne colle plus au thème et rappelle de près deux
    jeux existants. À changer avant une publication, rien d'urgent.

## 8. Points encore ouverts

- Publication sur GitHub Pages dès le jalon 1, pour jouer par lien?

Mesure bot planètes 2 à 5 (départs directs, 125 min) : la planète 5 se perdait 4 fois sur 6 (graines 1, 2, 4, 5), toujours coincée au stade 3 avec méthane 1 et ichor 8 pendant des dizaines de minutes. Cause : défaut du bot, pas du jeu. Les lignes vers les évents de méthane et les veines d'ichor, coupées sans cesse par l'ennemi, passaient à « abandonné » (-1) après 3 échecs et le restaient toute la partie, donc plus de méthane pour le neurogel du Cortex. Correction (scripts/bot.ts) : un nœud de méthane ou d'ichor abandonné est pardonné au bout de 6 min. Résultat planète 5 : graines 1, 2 et 4 passent de défaite à survie au stade 4. Réglage de contenu à envisager, non appliqué : sur la planète 5, un ou deux évents de méthane plus près du cerveau (grappe de départ) ou un coût du Cortex en neurogel moins lourd (1500 pour 700 méthane et 2 méthane par neurogel), car le chemin du stade 3 au stade 4 dépend d'une seule ressource très exposée.

Mesure contenu (planète 5, graines 1 à 6, 125 min, bot) : deux évents de méthane garantis de plus à 38-58 tuiles du cerveau pour les planètes 2 et plus (src/sim/world.ts, planète 1 inchangée, hachage des morceaux identique). Stade 4 des graines 1, 2, 4, 5 : 73/56/67/101 min avant, 48,8/47,3/61,7/63,6 après ; les 6 graines survivent au stade 4, aucune conquête encore. Coût du Cortex non touché.

Mesure contenu-01 (C3, planète 1, graines 1 à 6, 125 min, bot) : conquêtes 5 sur 6 avec et sans milieu (graine 2 bloquée dans les deux cas) ; médiane de conquête 67,1 min sans contre 78,6 à 79,3 avec (ratio 1,17 à 1,18, cible 1,05 non tenue), Cortex médian 49,3 contre 65,2 ; pulsions réussies 62 à 66 % ; budgetPer ramené de 0,02 à 0 sans effet sur la médiane (écart venu d'ailleurs, à creuser).

Diagnostic conquête planète 5 (bot, 125 min) : le bot ne conquérait pas parce que les 7 bastions (garnison 80, vie 9600 à 18000) prenaient 8 à 19 min chacun (pause de 4 min entre sièges, ligne vers le prochain camp reprise seulement après la pause, camp de taille fixe malgré 25 à 60 k de biomasse dormante) et surtout parce que la chaîne `else if` du camp bloquait tout dès qu'un rang (bombardes dans un anneau de moins de 1 tuile) n'avait plus de place : plus aucune couveuse ni matrice, forteresse laissée avec 0 à 30 créatures. Corrections bot : pause de 1 min si biomasse > 8000, ligne prolongée pendant la pause (jusqu'à 42 tuiles du camp), camp qui grossit avec la biomasse, essais de pose en cascade. Mesure : graines 2, 3, 4 conquises (100,6 / 106,5 / 85,7 min), graine 1 non ouverte, graines 5 et 6 en défaite tardive (97 et 112 min, régression à étudier : sièges plus rapprochés donc représailles plus denses). Réglage de contenu proposé, non appliqué : élargir la fenêtre des bombardes (portée 13 contre canon de forteresse 11, soit moins d'une tuile d'anneau) ou baisser la vie de la forteresse sur les planètes 4 et plus ; moins de bastions (bastionsPerPlanet 1 donne 7 bastions en planète 5).

Réseau maillé et débit du cerveau (spawner de tapis, bot, planète 1, graines 1 à 6, 125 min) : le réseau reste stocké en arbre (Segment.parent), mais rebuildDerived recalcule un arbre de plus court chemin (BFS depuis les racines, voisins dans l'ordre de DIRS) sur le graphe d'adjacence des segments : un parent déjà au bon rang est gardé, les branches coupées qui touchent le réseau sont rebranchées, couper ou retirer un maillon ne perd pas ce qu'une autre route relie (cutMeshed, meshSaved), et une pousse qui touche une autre branche déclenche la reconstruction en fin de pousse si le chemin change d'au moins 2. Conquêtes de la planète 1 avec le maillage : 57,0 / 86,3 / 62,4 / 46,4 / 52,1 / 57,4 min, 6 sur 6 (références 49,1 / 81,5 / 55,9 / 47,3 / 86,4 / 70,9 ; le bot courant sans maillage donne 60,4 / 62,6 / 55,0 sur les graines 1 à 3 contre 57,0 / 86,3 / 62,4 avec : la graine 2 est 24 min plus lente avec le maillage, à surveiller). Débit du cerveau : plafond de paquets par minute, BRAIN.sizes[stade].intake multiplié par Mods.intake (base 1, que des évolutions pourront relever), crédit rechargé à chaque tic avec une réserve de 10 s ; un paquet refusé attend sur sa racine, le vortex retombe sur la route normale. NEUTRE (INTAKE_NEUTRAL = Infinity) : le plafond actif n'a pas pu être mesuré au bot dans le temps imparti. À mesurer ensuite : relever le débit moyen absorbé par stade dans les RESUME du bot, puis poser intake à environ 1,5 fois ce débit moyen au stade 2 (départ proposé, à valider : 600, 1200, 2400 et 4000 paquets par minute aux stades 1 à 4) en vérifiant que la planète 1 reste conquise 5 graines sur 6 ; ajouter ensuite une évolution ou un organe qui relève Mods.intake (0,25 par niveau).

Mesure contenu conquête planète 5 (bot, 125 min, graines 1 à 6) : avant, 4 conquêtes sur 6 (graines 2, 4, 5, 6 à 117,8 / 88,6 / 124,4 / 65,7 min ; graines 1 et 3 non conquises, forteresse non ouverte ou ouverte à 74 min). Retenu : plafond du niveau de représailles à 4 (`CONQUEST.reprisalCap`, le compteur de bastions détruits continue) appliqué à la vie, aux dégâts, au budget des assauts, au répit, aux garnisons, patrouilles et colonnes ; vie de la forteresse x0,8 dès la planète 4 (`CONQUEST.fortressHpLate`). Après : 6 conquêtes sur 6 (graines 1 à 6 : 112,7 / 93,3 / 108,7 / 88,6 / 124,4 / 65,7 min). Planètes 1 et 2 inchangées par construction (4 bastions au plus, forteresse intacte avant la planète 4). Non appliqué, inutile : moins de bombardes au bot, fenêtre de bombarde élargie.

## Point de reprise (2026-12-09, version 148)

- Branches: le travail se fait sur la branche de la session, puis se pousse aussi sur `ccr-7e6020e8-pa4r4n`, la seule (avec main) que Pages déploie. Jamais de PR sans demande. Le dépôt est public.
- Le jeu est publié à https://martymart40.github.io/Mindustrio/ (workflow `.github/workflows/pages.yml`, se relance à chaque poussée) et en Artifact https://claude.ai/artifact/VN6jLd1kKTpmh5aUmvryQ9 (version 148, publiée par publish_files depuis dist/voracine.html de `dist/voracine.html`, coupée à partir de `<title>`, sans `</html>`).
- Fait récemment: spawner de tapis, réseau maillé, plafond de débit (neutre), suggestion de spawner en un toucher, retrait direct avec annulation, six biomes distincts (palettes, brume, motifs, arbres), plafond de représailles à 4 et forteresse réduite dès la planète 4 (planète 5: 6 graines sur 6 conquises par le bot), correctifs tactiles (barre rapide, vitesse après assaut, Gisement vers la ressource visée).
- Creux de 5 à 9 min, première passe (version 46): conseil d'économie `src/ui/economie.ts`, affiché quand le guide de défense n'a rien et que la biomasse dort (>= 500) : glandes de plus si la chitine du stade suivant manque, digesteurs si le minerai attend, sinon relier un gisement d'or ou de fer (cible pour la flèche et le bouton Gisement). Glandes et digesteurs ont un Fais-le (`planUsine` dans `src/sim/auto.ts`). Bot: `--conseils` affiche le conseil chaque minute, `--suivre-conseils` le suit. Graine 1: chitine du Ganglion bouclée à 8 min au lieu de plus de 13 ; ensuite l'or reste le goulot (900 d'or, environ 100 par minute) et la biomasse continue de s'empiler (8000 à 13 min). À décider: un usage de la biomasse au stade 2 qui fasse avancer l'or, ou un Ganglion moins gourmand en or, à mesurer au bot.
- Version 47: Ganglion à 700 d'or (au lieu de 900; bot planète 1, 100 min: conquêtes 48,7 / 93,8 / 51,8 / 51,4 / 56,1 / 50,8, 6 sur 6), Succion dès le stade 2 essayée sans effet (flags bot `--x-succion2`, `--x-or3=N`); réglages Qualité graphique (Auto, Haute, Moyenne, Basse) et Effets (Complets, Réduits) dans Confort (`src/ui/qualite.ts`); musique propre à chaque biome et ambiance de fond par biome avec curseur Ambiance (`src/ui/musique.ts`, `src/ui/ambiance.ts`, jamais écoutée en vrai: Playwright garde l'audio suspendu); zoom à un doigt (double toucher puis glisser, vue libre); paysage sur grand téléphone (915 px et plus): la colonne de pastilles ne recouvre plus la barre d'outils. Empilement des notifications près de l'assaut non reproduit en début de partie.
- Version 48: hauts faits (`src/ui/hautsFaits.ts`, 20 défis, localStorage `voracine.hautsFaits`, Menu puis Hauts faits, un seul message groupé de niveau critique); effets des grands moments (`src/render/moments.ts` et juice: onde de stade, liseré d'assaut, éclat de gisement relié, explosion de bastion; respectent Effets réduits et prefers-reduced-motion); Offrande en biomasse seule (900), proposée par le conseil quand la biomasse dépasse 2500, jamais si une matière du stade n'a jamais été trouvée (bot inchangé: conquêtes planète 1 identiques). Bot: `--sauver=MIN:CHEMIN` écrit une sauvegarde à importer dans le Menu pour tester une partie avancée au navigateur.
- Version 49: météo visible et cycle jour et nuit (`src/render/ciel.ts`, `src/render/cielMath.ts`, préférence Jour et nuit); conseil d'économie complété: or ou fer « au compte-gouttes » (rythme mesuré par le Meter du HUD, attente de plus de 6 min) puis Surrégime (seulement s'il reste la biomasse du stade). Bot `--suivre-conseils` lance aussi le Surrégime: sans effet net sur le stade 3, les graines 2 et 5 restent lentes faute d'or (le bot ne relie qu'un petit gisement).
- Version 50: priorité des matières rares sur les tentacules (`TENTACLE.priorite`, `src/sim/tentacles.ts`; bot `--x-sans-priorite` pour comparer). Planète 1, 100 min: stade 3 à 14,3 / 16,9 / 15,5 / 12,7 / 14,8 / 14,4, conquêtes 43,3 / 64,0 / 55,5 / 44,9 / 49,5 / 56,0 (6 sur 6, la graine 2 passe de 93,8 à 64,0). Sons de météo et de nuit (`src/ui/ambianceMath.ts`, `src/ui/ambiance.ts`, jamais écoutés en vrai). Voiles de nuit en calques HTML (`.vx-voile`) : le remplissage plein écran du canvas coûtait environ 20 % au rendu de nuit.
- Version 51: Mode photo (Menu, Photo de la colonie, `src/ui/photo.ts`: cadre toute la colonie, bandeau planète, stade, temps, partage au téléphone sinon PNG); couche d’assaut dans la musique (`src/ui/musiqueAssaut.ts`, basse et tambours en fondu); bruitages variés (hauteur et volume) et limités à 3 voix par 100 ms (`src/ui/sonVariation.ts`), nouveaux sons coupe, avant-poste, adaptation. Toujours jamais écoutés en vrai.
- Version 52: préférence Couleurs (Normales, Daltonisme rouge-vert, Contraste élevé; `src/render/couleurs.ts`, palette Okabe-Ito pour amis, ennemis et matières; organes, minicarte et codex non recolorés). La photo passe par la capacité `downloads` dans l’Artifact (déclarée, contrat 0.2.101).
- Priorité des matières rares revue : la réserve des cases du tronc (`TENTACLE.gardeRare`) affamait la biomasse au stade 3. Planète 5, 125 min: avec réserve 4 conquêtes sur 6 (stade 4 de la graine 2 à 69,7 min), sans priorité du tout 6 sur 6, priorité aux jonctions seule 5 sur 6 (stade 4 à 42,0 / 41,0 / 40,9 / 44,4 / 40,2 / 35,4; conquêtes 95,9 / non / 114,8 / 90,8 / 98,9 / 71,9). Planète 1, 100 min, jonctions seules: stade 3 à 14,1 / 16,8 / 15,9 / 13,5 / 15,3 / 14,6, conquêtes 57,0 / 57,2 / 62,2 / 50,8 / 72,1 / 49,1. Gardé: jonctions seules (`gardeRare: false`; bot `--x-garde` pour comparer), publié en version 53 avec la musique par stade (`src/ui/musiqueStade.ts`: contre-chant, arpège, nappe et accent aux stades 2 à 4, tempo +1 % par stade).
- Version 54: animations de vie (`src/render/vie.ts`: respiration des organes selon leur débit, bulles de glande et digesteur, pouls de retour des tentacules; coupées en Effets réduits, environ +4 % de dessin). Partie de 15 min au téléphone sous Playwright: vitesse rétablie après chaque assaut, aucune erreur, toasts jamais empilés (1 au plus au téléphone); 5 défauts d’interface corrigés (paysage 900 px et plus, Objectifs écrasée, tiroir Récolte recouvert, message de vitesse sur le bouton carte). 
- Version 55: placement des étiquettes de carte sans chevauchement (`src/render/etiquettes.ts`, priorités, rabattues dans la zone libre; cas exact non reproduit au navigateur, couvert par tests); recette téléphone sur sauvegardes du bot à 20 et 45 min (Ganglion, Cortex) en portrait et paysage: colonne de vue repliée sous « ... » sans outil, message de geste recentré à 915 px, fondu sur la bande de stock qui défile, « Pulsion » gardé au téléphone, hauts faits muets à l’import, biomasse des conseils arrondie à la centaine. Non testés: lancement d’attaque sur un bastion au navigateur. Le conseil d’économie attend 10 s de jeu après un conseil de défense (`GARDE_DEFENSE` dans hud.ts) pour ne plus alterner avec « Rebranche ».
- Version 56: siège guidé (`src/ui/conquete.ts`, planificateurs purs `planCamp`, `planSiege`, `pointDuCamp` dans `src/sim/auto.ts`): un bastion pris en 14 touchers au téléphone au lieu d’environ 30 à l’aveugle; `prefereCerveau` dans `src/ui/pousse.ts` (un toucher loin du réseau ne pousse plus depuis le cerveau à l’opposé); silhouettes d’humains par type en lutins (`src/render/humains.ts`, halo des dangereux, balancement de marche; les animations internes du titan, drone, sapeur et barge sont figées).
- Version 57: Fais-le de « Rebranche » (`planRebrancher` dans `src/sim/auto.ts`, branches coupées classées par valeur, un organe vaut 8 segments; conseil seulement si une branche porte un organe ou compte 3 segments); zoom de confort qui garde la cible de Voir à l’écran (`decisionZoomConfort` dans `src/ui/trouver.ts`). Un organe peut rester inactif après le rebranchement (non expliqué).
- Version 58: aperçu des gestes Fais-le (`src/ui/apercu.ts`, `drawPlan` partagé dans renderer.ts, organes en fantômes par `overlay.colle`; fantômes d’organes non vus au navigateur). Parcours débutant au toucher (`tests/ui/parcoursDebutant.test.ts`): 15 puis 16 objectifs sur 33 en 10 min, bloqué ensuite par l’or du Ganglion (660 sur 700 à 10 min); textes directs (`texteDirect`), biomasse manquante dite, noms de boutons du téléphone, Voir de l’épine sur le tapis (`src/ui/guideCible.ts`), `gisementsVoulus` jusqu’à 64 cases, consignes de stade.
- Version 59: marques de pose (`src/ui/marques.ts`): 3 places choisies par `planUsine` quand le guide attend l’organe tenu (glande, digesteur, aiguillon, couveuse), Voir centre la première. Effets réduits et digesteur vérifiés par tests seulement.
- Version 60: mixage mesuré pour de vrai (Chromium avec `--autoplay-policy=no-user-gesture-required`, enregistreur après le compresseur maître, scripts hors dépôt). Avant: musique à -16 dBFS RMS sur 400 ms, collée au seuil du compresseur, plus forte que l’alerte d’assaut (-24), jamais de saturation (crête -6 au pire). Changé: `GAIN_BUS` 0,35 vers 0,1 (0,07 mesuré idéal, jugé trop discret au téléphone sans écoute), nappe grave, couche d’assaut 0,75, pluie 0,4, facteurs par bruitage (`src/ui/mixage.ts`: alerte x2,5, repousse x1,8, organe x0,7, pose x0,5, explosion x0,55, mort x0,85). Fichiers WAV pour écoute humaine dans le scratchpad de la session (perdus avec elle). À valider à l’oreille.
- Version 61, demandée par le joueur (« bibittes qui volent, méga bibittes très très chères »): Ruche ailée (stade 3; libellule 48 PV vole et mord sol et air, guêpe cracheuse portée 5,5) et Cocon royal (stade 4, éclosion 180 s; Léviathan ailé 36000 PV, acide en zone, coût 18000 biomasse, 800 chitine, 500 or, 700 méthane; Béhémoth 28000 PV contre bastions, 15000 biomasse, 700 chitine, 400 or, 400 méthane, 6 ichor; un seul de chaque vivant). Un humain touche un volant si sa portée est d’au moins 3 et s’il n’est pas artilleur. Tests `tests/ailes.test.ts`, `tests/ailesOrganes.test.ts`. Bot inchangé (ne les construit pas); `--x-ailes`: conquête P1 graines 1 à 3 en 73,0 / 63,3 / 60,6 au lieu de 57,0 / 57,2 / 62,2 (pas triviale). Décor animé par biome (`src/render/ambiance.ts`, environ 0,5 ms par image, 70 détails au plus). Taille du texte (`src/ui/texte.ts`, variable CSS `--ts`, canvas plafonné à 1,2). `coupures()` ne compte plus les organes hors tapis ni en construction.
- Version 62: Terrier (stade 3; Fouisseuse 95 PV, invisible sous terre, premier coup x4, vise artilleurs et sapeurs; Bombe vivante 70 PV, explosion 120 à 60 sur 2,8 tuiles, n’explose pas si abattue avant la mèche), recette Nuée de la Ruche ailée (8 à 12 moucherons de 6 PV, ralentissement 40 % pendant 3 s via `Human.slow`, 36 au plus, poids 0,15 dans l’alerte). Les créatures au sol ignoraient déjà parois et obstacles. Bot inchangé; `--x-terrier` sans effet net lisible. Cerveau par stade et blessures (`src/render/cerveau.ts`, `cerveauDessin.ts`), finitions de 9 organes en Haute (`src/render/organesDetail.ts`, clé de cache `cleLutin`). Bleus du mode Daltonisme plus francs.
- Version 63: riposte humaine (`RIPOSTE` dans `src/sim/waves.ts`, poids nul sans volants ni fouisseuses, donc bot par défaut identique): Lance-filets (vague 5, dégâts x6 contre les volants, filet 2 s, méga exemptes; poids min(3, 0,4 x charge volante)) et Renifleur (vague 4, révèle les fouisseuses à 7 tuiles; poids min(2,5, 0,8 x fouisseuses)). Bot `--x-ailes` planète 5: stades finaux 3, 2, 2 au lieu de 3, 4, 3 (plus dur, survie 3 sur 3). Tentacules par stade (`src/render/tentacules.ts`, détails cuits dans le cache des morceaux, coupés sous zoom 11 et en qualité réduite).
- Version 64: Reine-mère (Cocon royal, 24000 PV, pond un rampant gratuit toutes les 5 s, 12 au plus; 17000 biomasse, 750 chitine, 450 or, 500 méthane, 400 neurogel), évolutions `cb_*` à niveaux (`maxLevel`): Crocs venimeux +8 %, Plaques chitineuses +10 %, Ailes puissantes, Couvée rapide, Instinct de meute; le bot ne les achète qu’avec `--x-bibittes` (sans casser l’équilibre). Bastions et forteresse redessinés (`src/render/forts.ts`, `fortsMath.ts`, ruines côté rendu, 24 au plus); les anciens `drawBastion` et `drawForteresse` de shapes.ts ne servent plus.
- Version 65: boss humains (`BOSS` et `HUMANS.mecha`/`HUMANS.croiseur` dans content.ts; Mécha 30000 PV, canon portée 17 toutes les 5 s, assauts 10, 30, 50; Croiseur volant 22000 PV, largage et bombes en ligne, assauts 20 et 40, dès 15 sur planètes 3+; barre `.vx-boss`, `src/ui/boss.ts`; bot `--x-boss=N`, `--sans-boss`). Orage (`src/sim/weather.ts`, `FOUDRE` et `METEO.orage`; prairie, massif, jungle; 45 s, éclair toutes les 7 à 15 s à moins de 16 tuiles du cerveau, vise humain, bastion, organe, tentacule; vision humaine 0,85; rendu `src/render/ciel.ts` et `orageMath.ts`, tonnerre retardé selon la distance). Bot P1 graines 1 à 6: toujours en vie, cerveau au pire 2500, conquêtes dans le bruit (somme 15 puis 13 avec boss).
- Version 66: Aérodrome (organe `aerodrome`, stade 4; 700 biomasse, 260 chitine, 140 or) qui éclot le Frelon de siège (volant 320 PV, vsPost x3,5, nouveau champ `vsHuman` x0,35) ou le Porte-nuée (méga volante 60000 PV, acide en zone, libellule gratuite toutes les 4 s, 8 au plus; 28000 biomasse, 1300 chitine, 800 or, 900 méthane, 700 neurogel, 10 ichor; bot `--x-portenuee`, P5 graine 1: rarement payable par le bot, gain modeste, baisser la biomasse si besoin). Teintes de colonie (`src/render/teintes.ts`, préférence `voracine.confort.teinte`, Magenta identique à avant, ΔE minimal testé contre humains et dangers; icônes de menus figées jusqu'au rechargement).
- Version 67: traces de bataille (`src/render/traces.ts`, `tracesDessin.ts`; 160 au plus en Haute, 80 en Moyenne, 24 en Basse; champ facultatif `id` de `Fx`, non sauvegardé; perf A/B sur s45 à CPU x4: 40 contre 39 fps, dans le bruit). Écran titre animé (`src/ui/ecranTitre.ts`, arrêté hors accueil) et passage de planète refait (`src/ui/cinematique.ts`, `sequenceMonde.ts`, 4,7 s, tap pour passer).
- Version 68: Méduse-sentinelle (organe `meduse`, stade 3, `src/sim/meduse.ts`, constantes `MEDUSE`; ne touche que l'air, 7 dégâts toutes les 0,5 s, ralentit 40 %, brûlure `Human.brule`; état `Organ.med` sauvegardé; ralentissement désormais appliqué au Croiseur et aux barges; conseil `bossConseilAerien`). Bot `--x-meduse` sur P5: aucun effet mesurable sur la chute du Croiseur (environ 340 s avec ou sans). Si on veut qu'elle compte contre le boss: monter ses dégâts contre `croiseur`.
- Version 69: éclairage de nuit (`src/render/eclairage.ts`, `eclairageMath.ts`; calque canvas à 0,5 de résolution en Haute, 0,3 en Moyenne, remplace le voile HTML quand actif; 72 lumières en Haute, 24 en Moyenne, rien en Basse ni de jour; contraste: obscurité 0,24; perf A/B nuit pleine 42,5 contre 42,1 fps). Musique: rythme par biome (`src/ui/musiqueBiome.ts`, `PROFILS_RYTHME`), thème de boss (`src/ui/musiqueBoss.ts`, -26,8 dBFS contre -29,2 pour l'assaut), passe-bas pendant l'orage. WAV dans le scratchpad `musique/`, non écoutés par un humain.
- Version 70: Nid d'ouvrières (organe `ouvrieres`, stade 3, `src/sim/ouvrieres.ts`, constantes `OUVRIERES`, état `Organ.ouv`; soin 6 PV/s, chantier +1,5 tic, reconnexion des coupures par `planGrowth`; bot `--x-ouvrieres` P1 graines 1 à 6: moins d'organes perdus sur 4 sur 6, mais biomasse moyenne plus basse sur 5 sur 6). Eau animée (`src/render/eau.ts`, 90 lutins en Haute, 40 en Moyenne; herbe au vent en Haute; pire cas plein lac zoom 24: -2 fps).
- Version 71: Banquise (`n % 7 === 0`, `BIOMES_BOUCLE = 6`; une sauvegarde déjà sur la planète 7 ou 14 change de biome; glace par `glaceAt` dans world.ts, `GLACE`; règle `froid: 0.7`, `GrowthJob.dehors`; météo `blizzard`; rendu neige dans ciel.ts, `src/render/pas.ts`). Bot sur la banquise en partant de la planète 7 sans carrière: défaites à 36 à 42 min sur 3 graines (planète 5 aussi 2 défaites sur 3); si trop dur, monter `froid`. Recette d'intégration: tout combiné sans erreur; daltonisme méduse et ouvrières; sauvegarde parfois introuvable après reload sous Playwright: artefact de l'origine file:// de Chromium, reproduit avec une page de 10 lignes, 0 perte sur 100 en http:// (servir dist/ en HTTP pour les recettes); `pagehide` compare désormais à `lastWrite`; copie de secours `voracine.sauvegarde.v1.illisible`, nouvelle partie plus écrite au démarrage). Haute à CPU x4 autour de 7 fps même sans ajouts récents.
- Version 72: performance Haute (couche sol hors écran avec marge 128 px et redessin partiel par morceau via `decor.chunkRev`, couche tentacules transparente, `DENSITE_MAX_HAUTE` 1,75 dans `src/ui/qualite.ts`; Haute 6,3 à 12,3 fps à CPU x4, dpr 2; Auto se stabilise à 0,65 au lieu de 0,5). Garde-fou `src/ui/gardeFluidite.ts` (toast une fois, sous 24 fps pendant 10 s). Vérifié: après 25 s de jeu x4 et un panoramique, le sol en cache est identique à un redessin complet.
- Version 73: Arbre-monde (organe `arbremonde`, `src/sim/arbre.ts`, `ARBRE`, état `state.arbre`; 45000 biomasse, 2200 chitine, 1200 fer, 1300 or, 1400 méthane, 1100 neurogel, 16 ichor; chantier 150 s; assaut spécial par humains `hunt`; aura 20 tuiles, spores éphémères `ttl`, siège x1,3, capture x1,6; choc 120 s; bot `--x-arbre`: rarement payable, épargne qui retarde la conquête). Convoi (`src/sim/convoi.ts`, `CONVOI`, type `camion`; toutes les 6 à 9 min dès le stade 2; bot par défaut modifié, écarts dans le bruit; les créatures en Chasse rejoignent un camion à moins de `CONVOI.rally`, les spores aussi avant de tourner autour de l'arbre).
- Version 74: voix des bibittes (`src/ui/voixBibittes.ts`, `voixBibittesMath.ts`, `bibittesSon.ts`; couche continue sur le curseur Ambiance, `PIC_ESSAIM` 0,1; 4 à 6 dB sous la musique; WAV non écoutés). Riposte anti-méga (`RIPOSTE.chasseur`, humain `chasseur` x5 contre les mégas et harpon `Creature.harpon`; `BALISTE` 500 dégâts toutes les 12 s portée 22, `Outpost.baliste`; nulle sans méga, bot par défaut identique; P5 avec mégas: Porte-nuée encore jamais tué sur la graine 2, il reste à l'arrière; durcir par `BALISTE.damage` ou `perMega`).
- Version 75: mode photo (`src/ui/modePhoto.ts`, `modePhotoUi.ts`; zoom 3 à 80 px par tuile, 6 filtres, image jusqu'à 4096 px; `hideTargets` aussi pour la photo de la colonie). Recette débutant 15 min: 1,6 notification par minute, pas de rafale; défaut corrigé: un toast en écrasait un autre en moins d'une seconde, et les conseils pendant une bannière se perdaient (file `FileAttente` dans `src/ui/messages.ts`, 3 au plus, 30 s, 3 s de lecture minimum). Objectifs du guide: 13 à 16 sur 33 en 10 min selon les parties.
- Version 76: Pont aérien (organe `pont`, `src/sim/pont.ts`, `Segment.aerien` sauvegardé dans le dernier champ compact 0/1/2; 70 biomasse, 25 fer, 3 par tuile; portée 12; segments 14 PV, hors SegIndex, dessinés en dynamique; pas de `--x-pont` au bot). Cosmétiques (`src/render/cosmetiques.ts`, `cerveauFormes.ts`, `motifsTentacules.ts`; préférences `cerveauForme`, `tentaculeMotif`; débloqués par hauts faits: Corail 1000 segments, Oursin assaut 5, Méduse Croiseur abattu, Nébuleuse Arbre-monde, Annelé stade Racine, Épineux première épine, Veines dorées planète conquise, Bioluminescent stade Cortex).
- Version 77: Défi du jour (`src/sim/defi.ts`, `src/ui/defiJour.ts`; graine FNV-1a de la date locale, 7 modificateurs, champ `state.defi` absent hors défi; score sur 20 min; sauvegarde `voracine.defi.sauvegarde.v1`, partie active `voracine.actif.v1`). Simulation: -33 à -39 % par tic sur états lourds (`src/sim/dense.ts` index dense des Map, `tapisVersion.ts`, plan du convoi mémorisé, `regrow` sans `generateChunk`), bot identique au bit près. Divergence du fuzz corrigée en version 78.
- Version 78: chute du cerveau (`src/ui/chute.ts`, `chuteDessin.ts`; 3,6 s, 1,2 s en réduit; jamais à la reprise ni via `__voracine.newGame`; ticks suspendus par un drapeau de `app.ts`, état identique; option Confort; sons `chute` et `impact`, `PIC_IMPACT` 0,16). Fuzz de déterminisme vert: `refreshDerived` en fin de tic (une coupe dans `tickCombat` laissait le tapis et `connected` périmés jusqu'au tic suivant, alors qu'un rechargement les reconstruit), test `tests/derivePerime.test.ts`.
- Version 79 : pluie de météores (src/sim/meteores.ts, render et ui, fragments = nœuds temporaires, escouades humaines), animations des unités (src/render/animations.ts, niveau selon la qualité), repères de bord corrigés sur grand écran (inView tient compte de sideW).
- Version 80 : Serpent céleste (src/sim/serpent.ts, serpentDessin.ts, state.megasEclos, déblocage après 2 mégas différentes ; le bot --x-serpent n'y arrive pas faute de biomasse), Ruche flottante (organe ruchevol, src/sim/ruche.ts, render/ruche.ts, ui/rucheUi.ts, commande ruche, bouton pont de la fiche réutilisé).
- Version 81 : styles visuels Classique/Néon/Encre (src/render/style.ts, styleLutin.ts, postStyle.ts ; Néon environ -3 fps), Libellule irisée (id irisee) et Scarabée-bombardier (scarabee) à l'Aérodrome (src/sim/escadrille.ts), nichée de l'aérodrome 8.
- Version 82 : Kraken des lacs (organe abysse, src/sim/kraken.ts, krakenDessin.ts, krakenUi.ts ; lac de 90 tuiles ; le bot --x-kraken n'en fait jamais éclore), effets de ciel (src/render/ambianceCiel.ts et ambianceCielMath.ts, calque demi-résolution dans app.ts).
- Version 83 : objectif d'épargne (src/sim/epargne.ts, src/ui/epargneUi.ts, bot --epargne=CIBLE ; graine 1 --x-arbre --epargne=arbre réunit à 79 min), évolution visuelle (src/render/evolutionVisuelle.ts, evolutionOrganes.ts, evolutionCerveau.ts ; organes servis par planches seulement).
- Version 84 : musique adaptative (src/ui/musiqueMegas.ts, musiqueCouches.ts : thèmes des mégas, météores, styles, aurores), recette d'intégration (pastille épargne order 5, défi compté dans insets, kraken découpé à l'eau, codex, effets réduits). Laissés : voile météo absent du mode photo, fragments indistincts en daltonisme.
- Version 85 : Arche volante (src/sim/arche.ts, render/arche.ts, ui/archeUi.ts, ancre mobile, cible d'épargne ; le bot --x-arche meurt à 45,7 min graine 1, jamais construite), biome Volcan n % 11 (src/sim/volcan.ts, render/lave.ts et volcan.ts, Terrain.Lave, règle Chaleur, météo eruption ; bot planète 11 comparable à 10).
- Version 86 : mode Bac à sable (src/sim/bac.ts, src/ui/bacUi.ts, commande bac, sauvegarde voracine.bac.sauvegarde.v1, hauts faits bloqués), Bestiaire illustré (src/ui/bestiaire.ts, portraits.ts, registre voracine.bestiaire.v1 qui part de zéro).
- Version 87 : boss Zeppelin-forteresse (src/sim/zeppelin.ts, zeppelinDessin.ts, moteursZeppelin.ts ; planète 4+, assauts 35/55/75, stade 3+, jamais sans anti-aérien ; pas réglé au bot), passe de performance (mini-carte en cache et non peinte cachée, getPref mémorisé 400 ms, clés de lutins mémorisées). Haute reste environ 10 % sous la v78, surtout drawBrain stade 4 (+1,1 ms) et solEnCache (+0,7 ms, cause inconnue).
- Version 88 : Lance-ciel (organe lanceciel stade 3, src/sim/lanceCiel.ts, lanceCielDessin.ts, lanceCielUi.ts ; 5 abattent le Zeppelin en 87 s au bot), cache du cerveau évolué (src/render/cerveauCache.ts ; Haute à environ 3 % de la v78 ; le surcoût de solEnCache était un artefact de mesure).
- Version 89 : carte galactique (registre voracine.galaxie.v1, portrait zoomé sur la colonie), Reine des tempêtes (méga volant, 72000 PV ; les humains la touchent à peine, les chasseurs de colosses meurent foudroyés avant de tirer : piste de rééquilibrage), récapitulatif de planète avant l'essaimage, mobilisation de l'épargne en fin de partie (bot --x-reinetempete et options --x-*), bruitages d'interface, finitions (fragments, voile, cerveau figé en pause). RESUME bot 1 60 identique à v80.
- Version 90 : Méduse céleste (créature `meduseceleste` de l'Aérodrome, src/sim/meduseCeleste.ts : soin de zone, paralysie via Human.pris, plafond 3, non construite par le bot) ; Reine des tempêtes : chasseurs de colosses immunisés à la foudre (TEMPETE.resisteChasseur = 0), 8 à 30 % de PV perdus en 15 min d'assauts tardifs. RESUME bot 1 60 identique à v80.
- Version 91 : Nuée-mère (créature `nueemere` du Cocon royal, src/sim/nueemere.ts, 120000 PV, coût biomasse 110000 ; cycle carapace 75 % / ventre ouvert 180 % des dégâts ; bot --x-nueemere), ombres de nuages (render/ombresNuages.ts), croissance et éclatement des organes (render/bourgeon.ts, juice organEclate), lueur des projectiles. RESUME bot 1 60 identique à v80.
- Version 92 : étirement et tassement des bibittes (render/etirement.ts), herbe foulée (render/herbeFoulee.ts), passe QA complète desktop et téléphone (seul correctif : .vx-cx-sum centré ; restes mineurs : bandeau Voir qui recouvre 9 px la barre rapide sur téléphone, boutons de la carte galactique au-dessus des planètes 25-26, apostrophes droites et courbes mélangées dans le Codex). RESUME bot 1 60 identique à v80.
- Version 93 : restes QA corrigés (bandeau d'annonce limité à gauche de la barre rapide en portrait, boutons de la carte galactique en rangée sous 700 px, encart Pour commencer à top 118 px en paysage bas, apostrophes courbes dans content.ts avec test tests/ui/codexApostrophes.test.ts). RESUME bot 1 60 identique à v80.
- Version 94 : drapeau de ralliement (commande `ralliement`, GameState.ralliement, src/sim/ralliement.ts, render/drapeau.ts, ui/ralliementUi.ts, rayon RALLIEMENT.radius 8, Chasse et Assaut seulement, repli prioritaire ; neuf boutons dans la barre, libellés à 10 px sous 430 px), bruitages mesurés hors ligne et rééquilibrés (ui/niveauxSfx.ts : enveloppe, LimiteurParSon ; passe-haut 30 Hz, écrêteur doux après le compresseur). Le fuzz de déterminisme prend environ 8 min sur la machine : lui donner un délai long. RESUME bot 1 60 identique à v80.
- Version 95 : ralliement validé en vraie partie (harnais /tmp scratchpad ral/mesure.ts, sauvegardes bot b29 et a49) ; RALLIEMENT.poursuite 20 et contact 14, chasseurs (veilleur, fouisseuse) exclus, structures ciblées dès que leur bord touche le rayon. Effet connu : un drapeau loin du cerveau affaiblit sa défense (75 humains tués contre 116 sur 12 min). RESUME bot 1 60 identique à v80.
- Version 96 : interface repliable demandée par le joueur (src/ui/replie.ts, classe .vx-replie, flèche au bord gauche, touche I, réglage voracine.confort.interface ; la barre de construction, ses tiroirs, les fiches et les alertes importantes restent). src/sim intouché.
- Version 97 : drapeau par couveuse (Organ.drapeau, commande drapeauCouveuse, prioritaire sur le drapeau général pour les créatures dont c.home est la couveuse ; fiche Consigne, mode drapeauVise dans app.ts) ; vie maximale arrondie dans la fiche et l'infobulle. RESUME bot 1 60 identique à v80.
- Version 98 : Marais toxique (biome `toxique`, n % 13 après banquise n % 7 et volcan n % 11 ; src/sim/toxique.ts : vase, bulles de gaz, brume qui réduit la portée humaine, météo Miasmes ; constantes TOXIQUE non éprouvées en partie complète ; remplace les planètes 13 et 26 : une partie sauvegardée sur ces planètes change de biome) ; humains animés (src/render/humainsVie.ts : variantes par hash, flash au coup, douilles, suspension, poussière). RESUME bot 1 60 identique à v80.
- Version 99 : Lance-flammes (humain `lanceflammes`, src/sim/lanceFlammes.ts, planète >= 3 et assaut >= 14, poids augmenté par la concentration de créatures ; braises state.braises ; explosion du réservoir à la mort) ; huit hauts faits (src/ui/hautsFaits.ts, compteurs ralliementChutes, gazTues, soinsCeleste, lancesAbattus remis à zéro à l'essaimage ; icônes et barres de progression). RESUME bot 1 60 identique à v80.
- Version 100 : Vessie-sentinelle (organe `vessie`, src/sim/vessie.ts, render/vessie.ts, ui/vessieUi.ts, constantes VESSIE ; stade 3, plafond 3, filaments sur volants humains avec Human.slow, repérage visuel 22 tuiles). Marais toxique éprouvé au bot (12 graines, planètes 11 à 14, 75 min) : entre Cendres et Banquise, aucune constante changée ; le bot perd toutes ses parties dès la planète 11 (faiblesse du bot). RESUME bot 1 60 identique à v80.
- Version 101 : ambiances de biome (render/ambianceBiomeMath.ts et ambianceBiomeDessin.ts, branchées dans le calque AmbianceCiel : cendres, banquise, marais, steppe ; massif et jungle restent les plus pauvres) ; hauts faits en pastilles ; Consigne compacte sur téléphone. src/sim intouché.
- Version 102 : Noctules et Perchoir (src/sim/noctule.ts, chasse de nuit, éblouissement par les projecteurs), ambiances Massif et Jungle (ambianceBiomeDessin.ts), portraits du codex recadrés.
- Version 103 : ergonomie téléphone (style.css), sons et lisibilité des noctules, PLANET_BUDGET_AJUST (planète 4 x1,06, planète 6 x0,92, mesuré au bot sur 12 graines), apostrophes courbes gardées par tests/apostrophes.test.ts, relecture des textes (« tuiles » partout), TamponLumieres.choisir plus rapide.
- Version 104 : fusée éclairante du lance-filets (src/sim/fusee.ts, FUSEE, nuit, planète 2 et plus), parcours débutant (bouton Commencer à jouer, épine avant l’animal, tiroirs filtrés au stade 1), lichens animés (src/render/lichens.ts), brume toxique pré-rendue. Restent du parcours débutant : bandeau d’outil du tentacule jargonneux, bouton Voir qui sort le cerveau de l’écran.
- Version 105 : éclipse (src/sim/eclipse.ts, planète 3 et plus, une par planète, estNuit vrai pendant 60 s ; le Kraken l’ignore), 6 hauts faits de la nuit (HAUTS_FAITS_NEUFS), parcours débutant suite (bandeau d’outil réduit au tutoriel, lien d’outil dans l’objectif, Voir cadre cerveau et cible).
- Version 106 : récap de planète enrichi (mentions), accessibilité (src/ui/focus.ts GardeFocus, rôles dialog, aria-live, contrastes), pastille Objectifs compacte en portrait, corrections de revue (noctule qui se téléportait, restes de planète à l’essaimage, volcan et noctules endormies, Kraken sous éclipse, assainirVessies). Reste : fiches d’organes non modales sans focus, compteurs de hauts faits qui survivent à l’essaimage (voulu ?).
- Version 107 : Fanal (src/sim/fanal.ts, FANAL, stade 3, nuit), Brouilleur (src/sim/brouilleur.ts, BROUILLEUR, planète 5 assaut 18 ; le bot ne pose pas de drapeau donc équilibre non mesuré), QA : chute annulée qui figeait la simulation (RappelFinChute), encart d’accueil fermable au clavier, Tab bouclé dans le récap.
- Version 108 : biome cristal (n % 17, src/sim/cristal.ts, Résonance sans état ; bot 16/17/18 : 17,9 / 11,4 / 11,3 min), musique de nuit (src/ui/musiqueNuit.ts), Brouilleur lisible, haut fait Piège à lumière (fanalTues), clavier bloqué pendant les cinématiques. Tests de chronométrage (path, postures, tentacles, combat) instables quand la machine est chargée : comparé à une version antérieure, même temps, pas de régression.
- Version 109 : bot `--nouveautes` et `--mesures` (Perchoir, Vessie, drapeaux) ; mesures : le Perchoir gagnait la planète 3 seul et la fusée ne servait à rien (trop peu de tireurs). Soldat porte aussi la fusée ; Perchoir cap 10, nichée 5, éclosion 16 s, coût 40, morsure 18 tics ; P3 avec Perchoir : 2 défaites sur 6 (avant 0). Tests de chronométrage en temps CPU (tests/_chrono.ts), fiables sous charge. Brouilleur : effet non démontré au bot (trop peu de parties au-delà de l’assaut 18).
- Version 110 : bulles de découverte (src/ui/bulles.ts, voracine.bulles.v1, via hud.toast groupe conseil), bouton Revoir les conseils (src/ui/conseils.ts), Échap et Espace dans les fenêtres (focus.ts).
- Planète 6, morts précoces (enquête 2026-12-08) : le mur est le Mécha-goliath de l’assaut 10 (33 min) quand le bot n’a pas atteint le stade 4 ; ajuster ses PV ou dégâts n’y change rien. Décision de conception en attente : retarder le premier Mécha, le lier au stade 4, ou ne pas doubler le budget de l’assaut 10. Outil : bot --journal-boss.
- Version 111 : préavis du premier boss (src/ui/boss.ts preavisBoss), ponte du Perchoir à 16 s (hatchTicks noctule retiré), sauvegardes robustes (src/sim/saveSain.ts), cibles tactiles, AntiRafale audio, textes de nuit liés aux constantes.
- Version 112 : seconds indices daltonisme (formes de matières, repères de barres 1 px réel, couleurs.ts), consignes souris sans « Poser », « tapis vivant », toast Pulsion (voracine.pulsionVue), build charset utf8, rebuildDerived en Int32Array.
- Version 113 : guide jusqu’à Ganglion sur la planète 1, conseils def-revenu/eco-* tenus 30 s, ligne Voie sur les cartes de stade, fer manquant dans les conseils d’organe, toasts sur 3 lignes, pastilles Objectifs en tête (order CSS), frameStart réserve le tiroir, corrections paysage. Bot : option --eco (meilleure économie, désactivée par défaut). Mesures des options du premier Mécha : scratchpad/mecha_options.md.
- Version 114 : export/import de toute la progression (src/ui/progression.ts, VORACINE1, LZW + FNV-1a), annonce d’arrivée (src/ui/regles.ts annonceArrivee), héritage gardé après essaimage, guide auto sur planète 2+, toasts regroupés par famille et plafonnés à 3 (src/ui/pile.ts), badge Journal limité aux entrées importantes.
- Version 115 : verdict de Production (src/ui/bilanProd.ts, Meter.net), bandeau Maintenant et Voie en deux temps (hud.ts vx-evo-now), toasts jusqu’à 6 lignes, unités lointaines lisibles la nuit (drawUnitsFar), HUD portrait compact (bloc max-width 560px, vx-calme). 
- Version 116 : table commune des raccourcis (src/ui/raccourcis.ts, tests/raccourcis.test.ts), hud.modaleOuverte() bloque les touches derrière les fenêtres (Nouveautés comprise), focus de la carte galactique, biomasse de la barre du haut = soldeBiomasse (bilanProd.ts).
- Version 117 : recherche Codex (src/ui/codexRecherche.ts) et bouton Retour, conseilDefaite (fin.ts), règle du défi dans le compteur, bac sans objectifs ni tutoriel et panneau réductible, num()/fmt() partout (src/ui/dom.ts, tests/typographieNombres.test.ts).
- Version 118 : aria-pressed et groupes nommés sur tous les réglages, prefers-contrast au premier lancement, src/ui/volumes.ts, HAUTS_FAITS_BASE (content.ts) et tests/hautsFaitsTous.test.ts, badge météo sur la première rangée en portrait, étiquette d’assaut lisible, appui long sur la colonne de vue. Tour des 24 planètes en bac : aucun défaut.
- Version 119 : cinématiques passables (src/ui/passer.ts, garde 0,35 s), hauts faits Soleil noir, Éclat fatal, Fin du brouillage (compteurs eclipseTues, cristalTues, brouilleursAbattus, sans effet de jeu).
- Version 120 : conseil neurogel au stade 3 (src/ui/neurogel.ts, compare au Mécha-goliath), résolution des saccades (src/ui/saccadeResolution.ts, saut d'au moins 2 crans), partage avec repli sans presse-papiers (src/ui/partage.ts), focus du Retour du Codex. RESUME bot 1 60 identique à v80.
- Version 121 : curseur au clavier (touche K, src/ui/app.ts, src/ui/entree.ts), carte galactique aux flèches, retour au Menu par Échap, Codex calculé depuis content (tests/ui/codexVerite.test.ts), colonne de vue au-dessus du tiroir en portrait, seuil paysage à 561 px. Textes du Drone et de Ponte ancienne corrigés. Audits sans gain : rendu (1,3 ms par image) et sim (0,3 ms par tick) en fin de partie. RESUME bot 1 60 identique à v80.
- Version 122 : évolutions en 7 catégories repliables (src/ui/categoriesEvo.ts, clés voracine.evoCat.*), organes de chaque stade calculés (src/ui/stades.ts). RESUME bot 1 60 identique à v80.
- Version 124 : type BossId et estBoss (HUMANS[t].boss) ; boss Rouleau-forge (planètes 1 et 2, assaut 5, 8500 PV, cycle 12 s blindé 25 % puis 5 s soupape 150 %, écrasement 16 dégâts / 24 tics, src/render/rouleauDessin.ts, bot --x-rouleau). Bot 25 min graines 1 à 12 : survie 24/24, combat 37 à 88 s. Nouvelle référence RESUME : res_rouleau.txt. Conception des boss suivants : scratchpad boss_neufs.md (Gyrodyne, Moissonneuse, Tour-phare, Pompe, Régie) ; conception ADN : adn_conception.md (en attente du joueur).
- Version 125 : boss Gyrodyne-faucheur (planète 2 et plus, assaut 8, 9000 PV, vole, passes annoncées par une ligne rouge, perte de vie plafonnée à 2 % par seconde, repart après 150 s de combat sans antiaérienne ; src/render/gyrodyneDessin.ts, bot --x-gyrodyne et --x-sans-dca). Bot planètes 2 et 3, graines 1 à 12 : 24/24, combat 49 à 63 s. Référence RESUME : res_gyrodyne.txt (identique à res_rouleau).
- Version 126 : boss Moissonneuse-trancheuse (P1 assaut 13, P2 assaut 15, 19000 PV, ne vise que les tentacules sans second chemin, 8 coupes par minute au plus, surchauffe x1,5, losanges sur les branches fragiles au préavis ; Mécha anticipé repoussé s’il collerait à un autre boss). Bot P1 et P2, 12 graines : 24/24, combat 47 à 90 s. Référence RESUME : res_moissonneuse.txt.
- Version 127 : histoire en 3 pages avant la chute d’une partie neuve (src/ui/histoire.ts, PAGES_HISTOIRE ; la dernière page taquine Marc, le frère du joueur, à sa demande : à retirer plus tard s’il le souhaite).
- Version 128 : boss Tour-phare (planètes 3 à 8, assaut 6, 14000 PV, faisceau 12 s puis lanterne exposée 6 s, fragilise x1,6 les organes éclairés, Fanal de nuit capte le faisceau, ne touche jamais le cerveau) ; règle de voisinage des boss généralisée (bossVoisin, bossFixe, bossTardif : le Mécha anticipé attend un assaut libre). Bot P3 et P4 : 24/24, combat 45 à 141 s ; le bot n’utilise pas le Fanal. Référence RESUME : res_phare.txt (identique à res_moissonneuse).
- Version 129 : histoire, deuxième page terminée par « Tout allait pour le mieux… jusqu’au jour où… » (demande du joueur), sans nouvelle entrée de nouveautés.
- Version 130 : fiche d’outil au-dessus du tiroir (src/ui/ficheOutil.ts, clés voracine.ficheOutil.replie et .details), micro-ligne de rôle sur les cartes du tiroir, fiche courte en portrait avec organe en main.
- Version 131 : boss Pompe-vampire (planète 4 et plus, assaut 10, src/sim/pompe.ts, aspire 0,5 % par seconde de biomasse, fer et chitine, plafond un quart du stock et 2500 par matière, jamais sous 120 de biomasse, rend 75 % si abattue, sans arme). Mécha anticipé à 12 dès la planète 4. Bot P4 et P5 : 24/24, combat 61 à 90 s, abattue 17 fois sur 24. Référence RESUME : res_pompe.txt (identique à res_phare).
- Version 132 : ADN étapes 0 et 1 (src/sim/adn.ts, matière adn, 5 familles en EvolutionDef répétables à 5 rangs 4/6/9/14/21, compteurs Mods adnEpine/adnAiguillon/adnAcide/adnFouet/adnParoi dans tickDefense, R3 et R5 provisoires avec champ prevu, relique b_adn remplace b_ichor, rangs pleins à l’essaimage ; bot : lignes VAGUES, PERF, ADN, options --sans-adn et --x-adn). Bot 60 min graines 1 à 6, P1 P3 P5 P6 : 1 mort au lieu de 3. Référence RESUME : res_adn1.txt. Suite prévue : étape 2 (perforation, zone), étape 3 (le nombre, waves.ts et scale.ts), étape 4 (fossiles), voir adn_conception.md.
- Version 133 : boss Régie-antenne (planète 5 et plus, assaut 4, src/sim/regie.ts, brouillage 10 tuiles, antenne repliée 7 s toutes les 21 s, sans dégât au cerveau). Calendrier P5 et plus : 4 Régie, 6 Phare, 8 Gyrodyne, 10 Pompe, 15 et 20 Croiseur, 35 Zeppelin, Mécha anticipé sur assaut libre. Bot P5 et P6 : 24/24, combat 48 à 144 s. Référence RESUME : res_adn1.txt (inchangée). Les six boss de boss_neufs.md sont faits.
- Version 134 : ADN étape 2 (perforation des Dards R3 2 cibles à 70 %, R5 4 à 100 % ; grappe des Dards du ciel 3 puis 5 volants, aiguillon seulement ; flaque du cracheur +40 % puis +80 % ; fouet en arc 4 puis 6 ; ronces de paroi 4 puis 8 ; constantes ADN.perceLargeur, perceAuDela, arcRayon). Bot --x-adn=60 : 0 mort sur 24. Référence RESUME inchangée (res_adn2 = res_adn1). Étape 3 (le nombre) en cours.
- Version 135 : ADN étape 3, le nombre (WAVES.foule : lourds 30 % du budget, légers 70 % x foule = (1 + 0,10 n)(1 + 0,20 (p-1))(1 + 0,02 rangs ADN) ; vie humaine +5 % par planète plafonnée x1,40, dégâts +10 % par planète ; 240 vivants au plus, file sortie en 70 s, waves.cadence). Bot 60 min graines 1 à 6, P1 P3 P5 P6 : humains par assaut x2 à x2,8 aux assauts 10 à 15, tués par minute x1,7 à x2,7, 1 mort (avant 2). Référence RESUME : res_adn3.txt.
- Version 136 : ADN étape 4, Fossiles génétiques (SiteKind fossile, planetFossils, 3 à 6 par planète à 55 à 140 tuiles, 20 s de lien pour +4 ADN, hors paliers de sites ; seedFossils pour les vieilles sauvegardes) ; ADN des boss et des sites réduit (bastion 2, forteresse 4, antenne 2, boss 2 à 5) ; bot va chercher les sites jusqu’à 150 tuiles (--sans-fossiles). Bot : ADN moyen par planète 38 à 53, 0 mort sur 24. Référence RESUME : res_adn4.txt. Le plan ADN (adn_conception.md) est terminé.
- Version 137 : équilibre d’après le bilan 128 parties (scratchpad bilan_equilibre.md) : BOSS.mecha.budget 1,2, BOSS.budgetDizaine 1,25, Mécha 24000 PV, PLANET_BUDGET_AJUST {1:1,12, 3:0,95, 4:1,06, 6:0,96, 7:0,93, 8:0,9}, rampStart 0,6, rampPerWave 0,10, Moissonneuse P1 11 et P2 13 (Mécha anticipé de P1 à 13). Bot P1 à P8, graines 1 à 8, 90 min : 0 mort sur 64 (avant 8). Croiseur de l’assaut 15 encore rude (biomasse sous 500 dans 44 % des visites). Référence RESUME : res_equi.txt.
- Version 138 : passe téléphone (fiche d’outil courte en paysage avec organe en main et effacée tiroir ouvert, fiche portrait sans description avant Détails, Annuler la pose au-dessus de la fiche, cibles 40 px, pastilles à droite de la colonne d’outils sous la barre du boss) ; HUD boss en portrait 249 à 145 px (vx-boss-hum humains restants, pastilles secondaires masquées, vx-msgs en bas), pastilles masquées et humains restants aussi en paysage. RESUME identique à res_equi.txt.
- Version 139 : rendu des foules (src/render/silhouettesLoin.ts lutins lointains, p50 draw 27 à 14 ms en Basse zoom 22, CPU 4x ; lutinsTournes.ts paliers de 22,5° dès 120 humains visibles, p50 de près environ -30 % ; posPrecedentes.ts remplace les Map de snapshot(), 15 à 1 µs) ; halo d’assaut au bord de l’écran (haloAssaut.ts, 14 à 150 humains hors champ, opacité 0,4 au plus). Banc : scratchpad micro.cjs. La scène sans humains coûte déjà 60 ms de près sans GPU (piste suivante).
- Version 140 : premier contact sur PC (encart Pour commencer qui survit au clic de l’histoire, Codex Règles clés avec l’épargne et le bac à la fin, clique ou touche selon le pointeur, objectif lisible avec Fais-le et Voir, matière nommée sur les cartes de stade) ; ombres de nuages composées en basse résolution (ombresNuages.ts, 22 à 8 ms de près, CPU 4x). À suivre : consignes avant le Rouleau-forge (un débutant y perd).
- Version 141 : boss Portique-largueur (planète 4 et plus, assaut 22, src/sim/portique.ts, portiqueDessin.ts, 18000 PV, charge 16 s blindé 35 %, anneaux de largage 5 s avant à 14 tuiles du cerveau, 2 puis 3 puis 4 fronts, escouades 4 soldats + 1 incinérateur, déchargé 8 s à 150 %, escorte 20 %, bot --x-portique). Bot forcé P4 P5 graines 1 à 12 : 24/24, combat 50 à 112 s, cerveau intact ; à 25 il n’apparaissait que 1 fois sur 20 en 90 min, d’où 22. Guide du Rouleau-forge (src/ui/rouleauGuide.ts : préavis chiffré, consigne des deux calmes, phases blindé et soupape). Textes clique ou touche partout (src/ui/geste.ts, tests/ui/gestesTextes.test.ts ; restent content.ts Vessie Ruche Arche Relique Fossile et bac.ts). Croiseur de l’assaut 15 laissé : sa biomasse sous 500 vient surtout du bot pauvre en continu (répit après boss testé : -15 à -24 % d’humains, rejeté).
- Version 142 : fiche d’outil repliée après la première pose à la souris (hud.fichePoseReussie, rappel vx-fo-astuce, FICHE_PC_MAX_PX 170, préférences respectées) ; rayonLointain des boss récents ramené à leur taille (humains.ts). Bot débutant : scripts/bot.ts --debutant=suit|ignore (12/12 contre le Rouleau-forge, rien changé au jeu). Long test navigateur (scratchpad stab/) : 0 erreur, tas 15 à 17 Mo, caches bornés.
- Version 143 : ligne de consigne pendant l’assaut (src/ui/assautLigne.ts, .vx-obj-flash : boss, coupure, objectif de liste ; HUD boss portrait 149 px), titre d’objectif sur plusieurs lignes dès 900x521.
- Version 144 : Zeppelin à l’assaut 24 puis tous les 20 (BOSS.zeppelinAssaut, zeppelinPeriode, bossTardif ; Croiseur garde 15, 20, 35, 40...) ; bot forcé P4 P5 : 24/24, audit 100 min : apparaît dans 4 des 5 parties qui atteignent le 24, 0 mort. Signatures sonores des boss d’épreuve (src/ui/sonsBoss.ts, 10 sons dans bruitagesRecettes.ts). Calendrier P4 et plus : 4 Régie (P5+), 6 Phare, 8 Gyrodyne, 10 Pompe, 15 et 20 Croiseur, 22 Portique, 24 Zeppelin, Mécha anticipé ou 30.
- Version 145 : planète 1 plus vivante après l’assaut 8 (WAVES.foule.fin1 : légers x min(2,4 ; 1 + 0,42 (n-7)), répit x0,6) ; bot P1 graines 1 à 8, 60 min : médiane d’humains après 30 min 26 à 48, 0 mort ; débutant suit 11/12, ignore 12/12 (la mort de la graine 10 existait déjà). Textes sans « touche » dans content.ts et bac.ts. Nouvelle référence RESUME : res_p1.txt.
- Version 146 : consignes de combat de chaque boss par phase (src/ui/bossGuide.ts, COURT_BOSS 45 caractères au plus), affichées sur la ligne d’assaut même pastille Objectifs masquée ; passe téléphone (nom du boss rétréci, pastilles en paysage SE, encart Pour commencer) ; découverte de l’ADN (src/ui/adnAide.ts, clés voracine.adn.premier, .fossile, .rang).
- Version 147 : signaux des boss par forme (src/render/signauxBoss.ts, couleurs daltonisme #e8407c et #f0e442) ; marques au sol hors champ et en vue éloignée (marquesPortiqueDansVue, src/render/marquesBoss.ts) ; notifications calmes en assaut (messages.ts : report au calme, au plus 2 au retour, textes longs abrégés, bascule hors du cerveau en portrait) ; sauvegarde des boss assainie (src/sim/saveBoss.ts, tests/bossSauvegardeTous.test.ts, environ 5 min) ; revue Fable des versions 136 à 145 (tests/revue136a145.test.ts, revueSuite.test.ts : blindage du Portique, départ des boss au sol, préavis du Rouleau au stade 1, compteur hors boss, répit fin1 dans neurogel et Codex).
- Version 148 : boss Excavatrice-pilleuse (Fable ; planète 3 et plus, assaut 12, src/sim/excavatrice.ts, excavatriceDessin.ts, 15000 PV, vise une racine récoltante à 12 à 60 tuiles, creuse 14 s blindée 45 %, roue bourrée 6 s à 150 %, benne jusqu’à 400 rendue si abattue, bot --x-excavatrice : 24/24, débutant 6/6) ; Mécha anticipé à 17 dès P3. Calendrier P4+ : 4 Régie (P5+), 6 Phare, 8 Gyrodyne, 10 Pompe, 12 Excavatrice, 15 Croiseur, 17 Mécha, 20 Croiseur, 22 Portique, 24 Zeppelin. Rendu : fond gelé sol + tentacules, paquets, nids et cracheurs en lutins (petitsLutins.ts). Messages hors du cerveau en paysage (placerMsgs, PLACES_MSGS). Bilan 2 (scratchpad bilan_equilibre2.md) : 0 mort sur 64 ; réglages proposés en cours de validation (P1 fin1 plus doux, Mécha plus vif).
- Débit du cerveau mesuré (bot `--debit`, planète 1, graines 1 à 6, 60 min ; matière absorbée par minute, tous genres, mycéliums et animaux compris, donc un majorant des paquets) : moyenne d'environ 700 au stade 1, 1840 au stade 2, 2350 au stade 3, 2330 au stade 4 ; pointes 1233, 2726, 4004, 3836. Plafond toujours NEUTRE. Si on l'active : environ 1300 / 2800 / 3600 / 4200 (1,5 fois la moyenne, au-dessus des pointes sauf au stade 3) pour ne gêner que les très gros réseaux, puis une évolution qui relève Mods.intake. À décider avec le joueur : c'est une contrainte de plus.
- Version 123 : Mécha-goliath option B (choisie par le joueur) (assaut 10 ordinaire ; premier Mécha au premier assaut n > 10 non multiple de 10 une fois le stade 4 atteint, escorte au budget doublé ; sinon l’assaut 30 compte comme le premier ; `mechaDone` et `boss` dans WaveState, boss décidé une fois à l’annonce par `drawDoctrine`, `bossDe`, `MECHA_STADE`). RESUME bot 1 60 change : nouvelle référence res_v122.txt (bot 1 60 : stade 3, assaut 6, 145 tués au lieu de 4). Survie 60 min, graines 1 à 8, base + eco : P5 15/16, P6 13/16, P7 11/16 (avant : 13, 6, 7).
- À faire en priorité (joueur surtout au téléphone, veut de l'automatisation mais un jeu intense): suite du creux (voir ligne précédente), notifications empilées près de l'assaut, plafond de débit à mesurer, test réel sur appareil.
- Règles: jamais de tiret quadratin ni demi-cadratin; pas de `process.env` dans `src`; sim déterministe (hash2); une entrée `nouveautes.ts` par version publiée (plafond 6); vérifier tsc, vitest hors fuzz, build, puis publier. Les tests de chrono échouent sous charge: les relancer seuls.
- Consommation: peu ou pas de Fable, exécutants Sonnet.
