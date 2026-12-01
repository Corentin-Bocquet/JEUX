# JEUX : notes pour Claude

App web de jeux multijoueurs entre amis (vanilla JS, modules ES, sans build), publiée par GitHub Pages
depuis `main` : https://corentin-bocquet.github.io/JEUX/ . Backend Supabase (projet partagé avec Learno,
tables et fonctions préfixées `jeux_`). Ne jamais toucher au repo Learno.

## Règles de l'utilisateur
- Tout le texte visible en français, au tutoiement. Interdit d'écrire le caractère tiret cadratin (U+2014), même dans le code.
- Aucun nom de marque déposée affiché (Uno, Monopoly, Scrabble, Tetris...) : noms génériques.
- Chaque jeu doit être jouable à plusieurs (amis en ligne ou robots).

## Où est quoi
- `js/engine.js` moteur (hasard reproductible, délais, fin de partie), `js/rooms.js` salons et robots.
- `js/games/index.js` registre des jeux ; `PUBLISHED` liste les nouveaux jeux visibles (les autres restent cachés).
- Un jeu = `js/games/<id>.js` (logique pure) + `js/views/<id>.js` + `css/g/<id>.css` + `tests/<id>.test.mjs`.
  Le cahier des charges complet d'un jeu est `docs/SPEC_JEUX.md`.
- `js/data/` contenus (dictionnaire français, questions...). `supabase/schema.sql` schéma idempotent.

## Commandes
- `npm install` puis `npx http-server -p 8765 -s -c-1 .` (serveur local, `?mock=1` = faux serveur).
- `npm test` (tests unitaires) ; `npm run e2e` (navigateur, Playwright).
- `tools/verifier-jeux.sh id1,id2` : tests + partie complète dans le navigateur + planche de captures.
- `tools/publier-jeux.sh "id1 id2" "message"` : rend visibles, teste, commit et pousse sur `main`.

## Travail en cours
Les jeux pas encore validés vivent hors de `main` ; leur sauvegarde est la branche `wip-jeux`
(restaurer avec `git checkout origin/wip-jeux -- <fichiers>`).
