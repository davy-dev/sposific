# Sposific

Prenez votre salon en photo, il devient une pièce 3D low-poly où vivent vos personnages.

Pour l'instant : une grande pièce à vivre (coin salon, coin repas, coin jeux) dont la porte d'entrée
ouverte donne sur un jardin clôturé (arbres, fleurs, banc, balançoire).

Projet perso, construit pas à pas avec l'aide de l'IA.

## Lancer le projet

Il faut [Node.js](https://nodejs.org) (version 20 ou plus).

```bash
npm install
npm run dev
```

Puis ouvrez l'adresse affichée (en général http://localhost:5173).

## Commandes

- Clic gauche sur le sol, un meuble ou un mur : le personnage s'y rend en contournant les meubles
- ZQSD (ou WASD) et flèches : marcher, dans la direction où regarde la caméra
- Glisser : tourner la vue
- Molette : zoomer (vue d'ensemble et 3e personne)
- Clic droit + glisser : décaler la vue (vue d'ensemble)
- V, ou les boutons en haut à droite : changer de vue
- Clic sur un personnage : en prendre le contrôle (les autres se promènent seuls)
- P, ou le bouton « Personnages » : ouvrir l'éditeur de personnages
- M, ou le bouton « Aménager » : arranger la pièce (voir plus bas)
- Bouton « Météo » : la vraie météo de votre ville (service gratuit Open-Meteo, mise à jour tous les
  quarts d'heure, jour et nuit compris), ou un temps choisi à la main : soleil, nuageux, couvert,
  brouillard, pluie, neige, orage, nuit
- E : agir sur ce que vise le petit rond au centre de l'écran (ou, en vue d'ensemble, sur l'objet le
  plus proche) : ouvrir ou fermer la porte d'entrée et le coffre à jouets, allumer la télé avec la
  télécommande de la table basse, s'asseoir sur la balançoire, le banc, le canapé, un fauteuil ou une chaise
  (E ou une touche de déplacement pour se relever), monter dans une voiture garée
- Au volant : Z/S pour avancer et reculer, Q/D pour tourner, E pour descendre

## La rue et l'immeuble

Derrière le jardin, un portail donne sur une rue : trottoirs, passage piéton, lampadaires,
voitures garées (on peut les conduire) et voitures qui circulent seules (elles s'arrêtent
devant les piétons). De l'autre côté, un immeuble de trois étages : on entre au rez-de-chaussée,
avec un hall (escalier, boîtes aux lettres) et un appartement meublé (séjour avec cuisine, chambre).
En vue d'ensemble, les étages s'effacent quand on est dedans, et la vue suit le personnage
quand il passe de la maison à la rue.

## Les vues

- **Vue d'ensemble** : la pièce vue de haut, comme une maison de poupée (murs de devant et plafond retirés).
- **3e personne** : la caméra suit le personnage, juste derrière lui.
- **1re personne** : on voit par les yeux du personnage.

## Les personnages

La famille de départ : Camron (le grand frère), Keyliah (la petite sœur), Rudy (le papa) et Leila (la maman).

Le panneau « Personnages » liste la troupe (jusqu'à 12) et permet, pour le personnage contrôlé,
de changer son nom, sa taille, sa carrure, sa peau, sa coiffure (17 au choix : afro, tresses, nattes collées, dreadlocks, lisses, chignon…), ses couleurs de vêtements et
son accessoire, ou de tout tirer au hasard. La troupe et les positions sont gardées dans le
navigateur (localStorage) : on les retrouve en rouvrant la page.

## Organisation du code

| Fichier | Rôle |
| --- | --- |
| `src/main.ts` | Rendu, lumières, clic et clavier pour se déplacer, boutons de vue, boucle principale |
| `src/camera/cameraRig.ts` | Les trois vues de caméra et le passage de l'une à l'autre |
| `src/world/room.ts` | La maison : murs, porte, meubles (et leur emprise au sol) |
| `src/world/garden.ts` | Le jardin autour de la maison, et la balançoire |
| `src/world/sky.ts` | Le ciel : nuages, pluie, neige, éclairs, nuit |
| `src/weather/realWeather.ts` | La vraie météo (Open-Meteo) |
| `src/ui/weatherPanel.ts` | Le panneau Météo |
| `src/world/furniture.ts` | Le catalogue des meubles |
| `src/world/layout.ts` | La description de la pièce (taille, couleurs, meubles), sauvegardée |
| `src/ui/roomEditor.ts` | Le panneau Aménager : poser, tourner, déplacer, supprimer, taille, couleurs |
| `src/world/photoColors.ts` | Les couleurs des murs et du sol tirées des photos (dans le navigateur) |
| `src/world/street.ts` | La rue : chaussée, trottoirs, lampadaires, voitures garées et circulation |
| `src/world/car.ts` | Une voiture : modèle, conduite au clavier, conduite automatique |
| `src/world/building.ts` | L'immeuble et l'appartement du rez-de-chaussée |
| `src/world/mall.ts` | Le centre commercial, ses magasins et leurs articles |
| `src/game/wallet.ts` | Les porte-monnaie des personnages et leurs sacs |
| `src/world/merge.ts` | Regroupe le décor immobile pour qu'il soit dessiné plus vite |
| `src/world/world.ts` | La maison et le jardin, reconstruits quand la pièce change |
| `src/world/interactable.ts` | Les objets qu'on utilise avec E (charnières, interrupteurs) |
| `src/characters/appearance.ts` | Ce qui décrit un personnage : options, couleurs, tirage au hasard |
| `src/characters/character.ts` | Le modèle 3D d'un personnage, son nom affiché et son animation de marche |
| `src/characters/cast.ts` | La troupe : ajout, suppression, sélection, promenades, sauvegarde |
| `src/ui/castPanel.ts` | Le panneau d'édition des personnages |
| `src/navigation/navGrid.ts` | La grille de déplacement et la recherche de chemin (A*) |

## Les pièces de la maison

À l'arrière : la chambre des enfants (deux lits, armoire, coffre à jouets), la salle de bain
(baignoire, toilettes, lavabo, machine à laver) et la chambre des parents. À l'avant : le salon
et la cuisine avec le coin repas. Chaque pièce a sa porte (E pour l'ouvrir ou la fermer). On peut
aussi ouvrir le frigo, allumer la cuisinière et la machine à laver, s'asseoir sur les toilettes.
En vue d'ensemble, les cloisons s'abaissent pour qu'on voie dans les pièces.

## Le centre commercial et le porte-monnaie

À droite de l'immeuble, de l'autre côté de la rue : un grand centre commercial Carrefour avec neuf
magasins (Carrefour, IKEA, Action, Normal, Lefties, Nike, Adidas, Zara et H&M, avec des rayons homme,
femme et enfant). Les enseignes portent juste le nom écrit, sans les vrais logos.

Chaque personnage a son porte-monnaie (bouton vert en haut à gauche ; un clic montre son sac),
avec 100 € pour de faux au départ. On vise un article et E l'achète : un vêtement, des chaussures ou
une casquette sont portés tout de suite, un meuble IKEA ou Action est livré dans la maison, le reste va
dans le sac. Le distributeur du hall d'entrée donne 50 € de plus.

## Aménager la pièce

Le panneau « Aménager » (touche M) permet de :

- ajouter un meuble du catalogue : il suit la souris, R le tourne, un clic le pose, Échap annule ;
- cliquer sur un meuble pour le choisir, puis le tourner (R), le déplacer ou le supprimer (Suppr) ;
- changer la largeur et la profondeur de la pièce (le jardin s'adapte) ;
- choisir la couleur des murs et du sol, ou les tirer de photos de votre pièce : les photos sont
  analysées dans le navigateur, rien n'est envoyé sur Internet ;
- revenir à la maison de départ.

La pièce est gardée dans le navigateur, comme la troupe.

## Feuille de route

1. **Fondations** : une pièce, une caméra, un personnage qui se déplace ✅
   - Vues à la 1re et 3e personne, déplacement au clavier ✅
2. **Personnages customisables** : éditeur d'avatar, plusieurs personnages autonomes ✅
3. **Pièce à partir de photos** : éditeur d'aménagement et couleurs tirées des photos ✅ ;
   détection automatique des meubles par une IA de vision (à décider)
4. **Objet à partir d'une photo** : génération 3D par IA, simplifiée en low-poly

Ensuite : s'inviter dans la pièce des autres, puis la VR/AR (WebXR).
