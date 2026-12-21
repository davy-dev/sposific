# Sposific

Prenez votre salon en photo, il devient une pièce 3D low-poly où vivent vos personnages.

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

## Les vues

- **Vue d'ensemble** : la pièce vue de haut, comme une maison de poupée (murs de devant et plafond retirés).
- **3e personne** : la caméra suit le personnage, juste derrière lui.
- **1re personne** : on voit par les yeux du personnage.

## Organisation du code

| Fichier | Rôle |
| --- | --- |
| `src/main.ts` | Rendu, lumières, clic et clavier pour se déplacer, boutons de vue, boucle principale |
| `src/camera/cameraRig.ts` | Les trois vues de caméra et le passage de l'une à l'autre |
| `src/world/room.ts` | Le salon low-poly et ses meubles (et leur emprise au sol) |
| `src/characters/character.ts` | Le personnage, son apparence et son animation de marche |
| `src/navigation/navGrid.ts` | La grille de déplacement et la recherche de chemin (A*) |

## Feuille de route

1. **Fondations** : une pièce, une caméra, un personnage qui se déplace ✅
   - Vues à la 1re et 3e personne, déplacement au clavier ✅
2. **Personnages customisables** : éditeur d'avatar, plusieurs personnages autonomes
3. **Pièce à partir de photos** : couleurs et meubles détectés par une IA de vision
4. **Objet à partir d'une photo** : génération 3D par IA, simplifiée en low-poly

Ensuite : s'inviter dans la pièce des autres, puis la VR/AR (WebXR).
