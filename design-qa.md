# Vérification visuelle de ScoreCompte 3

## Protocole

Les trois maquettes fournies dans la conversation ont été comparées côte à côte aux captures de l’application sous Chromium. Chaque paire présente la référence à gauche et le parcours réel à droite, sur deux surfaces de 390 × 844 pixels. Les captures utilisent une base locale de test, une saisie au clavier et le changement de style dans les options, sans modifier les scores au passage d’un style à l’autre.

La partie de Skyjo démarre sa quatrième manche. Léa a 43 points, Lou 53, Nina 21 et Sam 46. La couronne revient à Nina et la prochaine saisie à Léa. Les vérifications complémentaires couvrent les trois écrans à 360 × 640, la création, le podium et l’accueil mobile et ordinateur (1280 × 800).

## Première passe et corrections

| Priorité | Style | Constat | Correction et nouvelle vérification |
| --- | --- | --- | --- |
| P2 | Classique | Sur petit écran, le total fixe recouvrait une partie de la cellule active. | Hauteur de ligne et en-tête réduits, marges de défilement réservées. Les quatre lignes, la sélection bleue et les totaux sont visibles à 360 × 640. |
| P2 | Carnet | La dernière pastille touchait le clavier. | Lignes et clavier adaptés à la hauteur disponible. Les quatre prénoms et pastilles sont visibles en entier. La marge corail et la case active guident la lecture. |
| P2 | Arcade | Les repères joueurs et la lumière du pion différaient de la maquette. | Pastilles rondes, halo violet, couronne centrée et touches en relief. La sélection vert citron et les boutons de navigation restent visibles sur petit écran. |

## Contrôle final

Le style Classique conserve l’historique sous forme de grille et la saisie séparée. Carnet privilégie la liste verticale et le dé illustré. Arcade donne la priorité au score individuel et au pion. Le clavier, le signe, la correction, la validation et les options sont accessibles dans chaque présentation. Les trois parcours affichent les mêmes scores et le même classement. Aucun échec JavaScript relevé lors des captures.

Le podium indique la bonne gagnante. L’accueil passe à deux colonnes sur ordinateur. Les principales actions sont visibles sur les captures mobiles. Les polices et illustrations sont intégrées à l’application.

Les écarts P3 retenus concernent la texture du papier et les détails de lettrage. Les aplats unis préservent la lisibilité et les polices embarquées fonctionnent hors ligne. Les initiales de Léa et Lou sont volontairement différenciées. Un contrôle sur appareils physiques reste utile pour les claviers virtuels et le retour haptique.

final result: passed
