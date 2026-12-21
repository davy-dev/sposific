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
- Glisser : tourner la caméra
- Molette : zoomer
- Clic droit + glisser : décaler la vue

## Organisation du code

| Fichier | Rôle |
| --- | --- |
| `src/main.ts` | Rendu, caméra, lumières, clic pour se déplacer, boucle principale |
| `src/world/room.ts` | Le salon low-poly et ses meubles (et leur emprise au sol) |
| `src/characters/character.ts` | Le personnage, son apparence et son animation de marche |
| `src/navigation/navGrid.ts` | La grille de déplacement et la recherche de chemin (A*) |

## Feuille de route

1. **Fondations** : une pièce, une caméra, un personnage qui se déplace ✅
2. **Personnages customisables** : éditeur d'avatar, plusieurs personnages autonomes
3. **Pièce à partir de photos** : couleurs et meubles détectés par une IA de vision
4. **Objet à partir d'une photo** : génération 3D par IA, simplifiée en low-poly

Ensuite : s'inviter dans la pièce des autres, puis la VR/AR (WebXR).
