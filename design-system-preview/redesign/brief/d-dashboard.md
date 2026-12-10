# Maquette « Aperçu » (tableau de bord) de Demain, style Brume

Lis ce fichier en entier avant d'écrire une ligne.

## Contexte
Demain est une app web de budget personnel, auto-hébergée, pour une seule personne. Elle montre les soldes réels et les éléments planifiés datés, jamais d'estimation. Le style retenu s'appelle Brume : une banque privée la nuit (thème sombre) ou au petit jour (thème clair). Fond graphite ou gris pâle, texte gris lavande ou graphite, jamais de blanc pur ni de noir pur. Une seule nappe de brume floue, faite des couleurs du logo, derrière le solde. Pas d'ombres : la profondeur vient des surfaces et de capsules de verre. Calme, aéré, feutré. Graisse 500 au maximum.

Deux pages :
- `b-brume.html` = « / », l'accueil (déjà fait, essentiel, très aéré). **Tu n'y touches pas.**
- `b-dashboard.html` = « /dashboard », la page « Aperçu » : **c'est ton livrable.** Mêmes données, plus deux blocs, en grille dense : en desktop, l'essentiel se lit sans défiler.

Le logo ramène à l'accueil. L'item « Aperçu » de la navigation mène au tableau de bord.

## Livrable
- Un fichier `design-system-preview/redesign/b-dashboard.html`.
- Il lie `brume.css` (`<link rel="stylesheet" href="brume.css">`), qui porte les tokens, les deux thèmes et les composants de l'accueil. Le CSS propre au tableau de bord va dans un `<style>` de ta page, après ce lien. JS vanilla inline.
- **Ne modifie ni `brume.css` ni `b-brume.html`.** S'il te manque un token ou une variante, demande-moi (voir « Demande-moi »).
- Ressources externes, et seulement celles-ci : Outfit (Google Fonts, déjà dans l'accueil) et Phosphor light `https://unpkg.com/@phosphor-icons/web@2.1.1/src/light/style.css`.
- Responsive de 375 à 1440 px, sans défilement horizontal à 375.
- Pas de commit, pas de git, aucun autre fichier.

## Réutilise, ne réécris pas
Copie depuis `b-brume.html` : le `<head>` (polices, icônes, lien `brume.css`, script d'initialisation du thème), le lien d'évitement, la barre haute (logo en lien, œil, bouton de thème, engrenage mobile, « Ajouter une transaction »), les deux capsules de navigation, le graphe (données, tracé, couloirs, repère, infobulle, clavier, segmenté, table `.sr-only`), « Masquer les montants » et la bascule de thème. Garde les mêmes classes quand le composant est le même, pour hériter de `brume.css`. Adapte seulement :
- `<title>Aperçu · Demain</title>` ;
- logo : `href="b-brume.html"`, **sans** `aria-current` sur cette page ;
- item « Aperçu » des deux navigations : `href="b-dashboard.html"` et `aria-current="page"` ;
- la hauteur du graphe (voir plus bas).

## Tokens (déjà dans `brume.css`, pour référence)
Thème initial = `prefers-color-scheme`, puis le bouton de l'en-tête (persisté dans `localStorage` sous `demain-theme`, déjà codé).
- Surfaces : `--bg`, `--surface` (cartes), `--surface-glass` (verre, avec `backdrop-filter: blur(var(--blur-glass))`), `--line`, `--line-strong`.
- Texte : `--fg`, `--fg-muted` (petit texte, ≥ 4,5:1), `--fg-dim` (**seulement à 24 px et plus** : décimales, début de phrase en deux tons).
- Actions : `--btn` / `--on-btn` / `--btn-hover`, `--hover` (survol des boutons de verre), `--glass-hover`, `--ring`.
- Brume : `--mist-sky`, `--mist-aqua`, `--mist-rose`, `--mist-peach`, `--mist-opacity`.
- Données : `--line-savings` (courbe Épargne), `--line-checking` (courbe Comptes courants).
- Catégories (pastilles de 8 px et segments de la barre uniquement, jamais sur du texte) : `--cat-housing` Logement, `--cat-groceries` Courses, `--cat-transport` Transport, `--cat-subscription` Abonnements, `--cat-provision` Provision, `--cat-savings` Épargne, `--cat-other` Autres, Loisirs et Revenus.
- Rayons : `--radius-capsule` 16 px, `--radius-big` 28 px. Espacements : 4, 8, 12, 16, 20, 24, 28, 32, 48, 64, 96 uniquement.

N'écris aucune couleur en dur : seulement ces tokens.

## Échelle typographique du tableau de bord
Une seule famille : Outfit 300, 400, 500. Chiffres tabulaires sur tout montant.

| Usage | Desktop | Mobile 375 |
|---|---|---|
| date · h1 « Aperçu » | 15 px 400 (date `--fg-muted`, h1 `--fg`) | 14 px |
| montant « Disponible aujourd'hui » | 72 px 300, interligne 0.95, approche −0.02em, « ,36 € » en `--fg-dim` | 44 px |
| phrase de fin de mois (deux tons) | 24 px 300, interligne 1.17 | 24 px |
| titre de carte (h2) | 20 px 400, interligne 28 px | 20 px |
| sous-titre dans une carte (h3) | 15 px 400 `--fg-muted` | 15 px |
| montants des comptes | 24 px 300, décimales en `--fg-dim` | 24 px |
| chiffres du mois | 28 px 300 | 24 px |
| texte de liste, montants de liste | 15 px 400 | 15 px |
| détails, libellés, axe, dates | 13 px 400 `--fg-muted` | 13 px |

Sous 24 px, jamais de `--fg-dim` : les décimales restent en `--fg`.

## Cartes
Toutes les cartes : fond `--surface`, rayon 28 (24 sur mobile), padding 28 (20 sur mobile), **aucune ombre, aucune bordure**, `overflow: hidden`. Le verre est réservé à ce qui flotte : les raccourcis sur la brume, les boutons ronds, la navigation, l'infobulle.

En-tête de carte : h2 à gauche ; à droite, si la carte mène à une page, un **bouton rond lien** 36 × 36 (44 × 44 sur mobile), bordure 1 px `--line-strong`, fond transparent, icône `ph-arrow-up-right` 18 px, nom accessible donné ci-dessous, survol `--hover`. Marge sous l'en-tête : 16 px.

## Grille desktop 1440
Bord de page 32 px, 12 colonnes, gouttière 24 px, cartes d'une même rangée étirées à la même hauteur.

0. **Barre haute** : identique à l'accueil (72 px).
1. **Rangée titre** : date « Jeudi 10 décembre 2026 » · h1 « Aperçu », sur une ligne, comme sur l'accueil. Marge haute 8, marge basse 16.
2. **Rangée 1** : carte Solde (8 colonnes) + carte Comptes (4 colonnes).
3. **Rangée 2** (marge 24) : carte graphe (8) + carte À venir (4).
4. **Rangée 3** (marge 24) : carte Décembre (7) + carte Transactions récentes (5).
5. Marge basse de 120 px pour la capsule de navigation.

**Cible mesurable** : à 1440 × 900, le bas de la rangée 2 est à **812 px au plus** (`getBoundingClientRect().bottom`), pour que solde, comptes, graphe et à venir se lisent sans défiler au-dessus de la capsule. Pour l'atteindre, règle la hauteur du graphe entre 200 et 240 px. Si ça ne suffit pas, demande-moi.

### Carte Solde (la seule brume de la page)
- **Brume** : un `div` en `position: absolute`, `aria-hidden`, `pointer-events: none`, dans la carte, qui la rogne par son rayon. Environ 560 × 420 px, placé en haut à droite (`right: -80px; top: -100px`). Même fond que la brume de l'accueil : 4 dégradés radiaux `--mist-sky`, `--mist-aqua`, `--mist-rose`, `--mist-peach` en diagonale, du haut à droite vers le bas au centre, `filter: blur(40px)`, `opacity: var(--mist-opacity)`. Aucune animation. Aucune autre brume, aucun autre dégradé sur la page.
- **Colonne gauche**, de haut en bas : le repère « Aujourd'hui », l'astérisque SVG de l'accueil (copie-le, `aria-hidden`), « Fin du mois » (15 px `--fg-muted`, marge basse 16) ; « Disponible aujourd'hui » (15 px `--fg-muted`, marge basse 8) ; le montant 72 px ; marge 20 ; la phrase « Fin décembre, » en `--fg-dim` puis « 11 660,87 € prévus. » en `--fg` (nom accessible « Fin de mois prévue », comme sur l'accueil) ; marge 6 ; « Point bas du compte courant : 1 296,93 € le 28 déc. » en 15 px `--fg-muted`.
- **En bas à droite** : les deux raccourcis en capsules de verre empilées (classes de l'accueil, largeur 300, hauteur 64, gouttière 12), alignés sur le padding de la carte : « 7 transactions à catégoriser » (`href="#transactions"`) et « 2 paiements à régler » (`href="#a-venir"`).
- Hauteur min 292 px.

### Carte Comptes
- h2 « Comptes » ; bouton rond « Voir les comptes » (`href="#comptes"`).
- Trois rangées de 64 px séparées par un filet 1 px `--line` (pas de filet sous la dernière). Grille `[infos 1fr][montant auto]`, gouttière 16. Infos : nom 15 px `--fg`, détail 13 px `--fg-muted`, puis pour les livrets une jauge fine (2 px, largeur 120 px, piste `--line-strong`, remplissage `--fg`, marge haute 6, `role="img"` et `aria-label`). Montant 24 px 300 à droite, centré verticalement.

| Compte | Détail | Jauge | Montant |
|---|---|---|---|
| Compte courant | Fin de mois prévue 1 296,93 € | aucune | 2 318,42 € |
| Livret A | Plafond 22 950,00 € (rempli à 37 %) | 37 %, « Plafond rempli à 37 % » | 8 563,94 € |
| Livret Jeune | Plein · déborde vers Livret A | 100 %, « Plein » | 1 600,00 € |

### Carte graphe « Soldes de fin de mois »
Le graphe de l'accueil, dans une carte de 8 colonnes : en-tête avec h2 à gauche et segmenté « Mois à venir » à droite (3 mois, 6 mois actif, 12 mois). Dessous, la phrase « Valeurs réelles jusqu'à novembre, puis éléments planifiés datés. Rien d'autre n'est estimé. » en 13 px `--fg-muted`, marge basse 12. Graphe à la hauteur réglée (200 à 240 px), redessiné à la largeur réelle de son conteneur. Tout le reste (couloirs, repère « Aujourd'hui », infobulle, clavier, table `.sr-only`) comme sur l'accueil.

### Carte « À venir d'ici la fin du mois »
- h2 « À venir d'ici la fin du mois » ; bouton rond « Voir le calendrier » (`href="#a-venir"`). La carte porte `id="a-venir"`. Pas de lien en bas de liste.
- Rangées de 48 px (64 px pour Carburant), séparées par `--line`. Grille `[date 48px][pastille 8px][libellé 1fr][montant auto]`, gouttière 12. Date 13 px `--fg-muted`, libellé 15 px `--fg`, détail 13 px `--fg-muted` dessous, montant 15 px à droite.

| Date | Pastille | Libellé | Détail | Montant |
|---|---|---|---|---|
| 12 déc. | `--cat-housing` | Loyer | Logement | −720,00 € |
| 12 déc. | `--cat-subscription` | Streaming musical | Abonnements | −10,99 € |
| 15 déc. | `--cat-transport` | Assurance auto | Transport | −48,20 € |
| 15 déc. | `--cat-provision` | Carburant | Provision · reste 42,30 € sur 90,00 €, puis sur une deuxième ligne une jauge 2 px de 54 px (47 %) et « 47 % restant » | −42,30 € |
| 28 déc. | `--cat-savings` | Virement vers Livret A | Épargne | 200,00 €, sans signe, précédé de l'icône `ph-arrows-left-right` (nom accessible « Virement interne ») |

### Carte « Décembre, au 10 »
- h2 « Décembre, au 10 », sans bouton.
- Deux colonnes égales, gouttière 32, séparées par un filet vertical 1 px `--line` :
  - **gauche** : grille 2 × 2 de chiffres, libellé 13 px `--fg-muted` et valeur 28 px 300, filets `--line` entre les cases (comme l'accueil). « Entrées » +2 140,00 €, « Sorties » −1 586,58 €, « Net du mois » +553,42 €, « Épargne du mois » +200,00 €. Dessous (marge 20), la phrase « La plus grosse sortie vient de Logement : 45 % des sorties. » en 15 px `--fg-muted`, « Logement » en `--fg` 500.
  - **droite** : h3 « Sorties par catégorie » ; marge 12 ; une barre empilée de 8 px de haut, rayon 4, un segment par catégorie dans l'ordre du tableau, largeur proportionnelle au montant, 2 px d'écart entre segments (le fond de la carte passe dans l'écart), `role="img"` avec `aria-label="Répartition des sorties de décembre par catégorie"` ; marge 16 ; la légende, une liste de 5 rangées de 32 px : pastille 8 px, nom 15 px, montant 15 px aligné à droite, pourcentage 13 px `--fg-muted` dans une colonne de 40 px alignée à droite.

| Catégorie | Couleur | Montant | Part |
|---|---|---|---|
| Logement | `--cat-housing` | −713,96 € | 45 % |
| Courses | `--cat-groceries` | −348,20 € | 22 % |
| Transport | `--cat-transport` | −221,40 € | 14 % |
| Abonnements | `--cat-subscription` | −95,47 € | 6 % |
| Autres | `--cat-other` | −207,55 € | 13 % |

Total −1 586,58 €, parts arrondies = 100 %. La couleur ne porte aucune information seule : nom, montant et part sont écrits.

### Carte « Transactions récentes »
- h2 « Transactions récentes » ; bouton rond « Voir les transactions » (`href="#transactions"`). La carte porte `id="transactions"`.
- 6 rangées de 52 px séparées par `--line`, même grille que À venir. Une transaction à catégoriser a une pastille creuse (anneau 1 px `--fg-muted`, fond transparent) et, à la place de la catégorie, une étiquette texte « À catégoriser » : 13 px `--fg`, hauteur 22, padding 0 8, rayon 999, bordure 1 px `--line-strong`. Le mot porte l'information, pas la couleur.

| Date | Libellé | Catégorie | Pastille | Montant |
|---|---|---|---|---|
| 10 déc. | Supermarché | À catégoriser | creuse | −62,35 € |
| 10 déc. | Boulangerie | À catégoriser | creuse | −4,20 € |
| 9 déc. | Station-service | Transport | `--cat-transport` | −47,70 € |
| 8 déc. | Cinéma | Loisirs | `--cat-other` | −11,50 € |
| 5 déc. | Pharmacie | À catégoriser | creuse | −18,90 € |
| 1 déc. | Salaire | Revenus | `--cat-other` | +2 140,00 € |

## Mobile 375, élément par élément
Une colonne, bord 16 px, cartes séparées de 16 px, rayon 24, padding 20.
- **Barre haute** : celle de l'accueil en mobile, telle quelle (logo 24 px en lien, puis œil, thème, engrenage, « + », tous 44 × 44).
- **Rangée titre** : date · h1 en 14 px, marge haute 8, marge basse 16.
- **Carte Solde** : brume réduite (environ 360 × 300, `right: -120px; top: -90px`, `blur(32px)`). Repère avec l'astérisque en 14 px ; « Disponible aujourd'hui » 14 px ; montant 44 px sur une ligne ; phrase 24 px sur deux lignes au plus ; point bas 14 px (deux lignes permises) ; puis les deux raccourcis pleine largeur, hauteur 56, empilés, gouttière 10, marge haute 20.
- **Carte Comptes** : en-tête avec bouton rond 44. Rangées en hauteur automatique, padding vertical 14 : nom et détail à gauche (le détail peut passer sur deux lignes), jauge 120 px dessous, montant 24 px à droite, centré.
- **Carte graphe** : h2, puis le segmenté pleine largeur dessous (boutons 44 px de haut), phrase 13 px, graphe 220 px, un mois sur deux sur l'axe (déjà géré par le code de l'accueil sous 480 px).
- **Carte À venir** : bouton rond 44. Grille `[date 48px][pastille 8px][libellé 1fr][montant auto]`, gouttière 8, rangées de 60 px au moins ; Carburant garde sa jauge sur une deuxième ligne de détail.
- **Carte Décembre** : les deux colonnes passent l'une sous l'autre : d'abord la grille 2 × 2 (valeurs 24 px), puis la phrase, puis un filet horizontal `--line` (marge 20 au-dessus et au-dessous) à la place du filet vertical, puis « Sorties par catégorie », la barre pleine largeur et la légende.
- **Carte Transactions récentes** : bouton rond 44. Même grille que À venir ; l'étiquette « À catégoriser » prend la place de la catégorie sous le libellé.
- **Navigation** : la capsule mobile de l'accueil, « Aperçu » actif. Marge basse 100 px sous la dernière carte.

## Interactions
- Masquer les montants : tous les montants de la page, nouveaux blocs compris (`data-amount`, flou, `aria-hidden` : code de l'accueil).
- Bascule de thème : code de l'accueil, sans transition de couleur.
- Graphe : segmenté, infobulle au survol et au clavier (flèches, Échap), comme l'accueil.
- Survol seulement sous `@media (hover: hover) and (pointer: fine)` ; appui `:active` en `transform: scale(0.97)` 120 ms ease-out sur boutons et liens ; focus visible partout (anneau 2 px `--ring`, décalage 2 px).
- Lien d'évitement « Aller au contenu ».

## Motion : décidée, n'en ajoute pas
Aucune animation d'entrée : tout est visible au chargement. Indicateur du segmenté 200 ms `cubic-bezier(0.23, 1, 0.32, 1)` sur `transform` ; partie prévue des courbes en fondu 160 ms ; infobulle 120 ms ; flou des montants 180 ms. Sous `prefers-reduced-motion: reduce`, tout à 0 ms (déjà dans `brume.css`).

## Format et accessibilité (WCAG 2.2 AA)
- Nombres en français : espace fine insécable U+202F pour les milliers, virgule décimale, espace insécable U+00A0 avant « € », vrai signe moins U+2212, « + » pour les entrées. Espace insécable U+00A0 entre le jour et le mois (« 10 déc. »).
- `lang="fr"`, un seul h1 (« Aperçu »), `header` / `nav` / `main`, un h2 par carte, `aria-current="page"` sur Aperçu, `aria-pressed` sur les bascules, nom accessible sur chaque bouton icône.
- Texte ≥ 4,5:1 ; ≥ 3:1 seulement à 24 px et plus. Cibles ≥ 24 × 24 px en desktop, ≥ 44 × 44 px en mobile. Aucune information par la couleur seule.

## Garde-fous (critères de ma revue finale)
Interdits :
- Fond de page en dégradé, maillage ou orbes ; une seule brume, dans la carte Solde.
- Sur-titre ou kicker au-dessus d'un titre ; numéros de section.
- Texte en dégradé ; cartes imbriquées ; bordure colorée sur un côté.
- Emoji, caractères Unicode à la place d'icônes : Phosphor light uniquement.
- `box-shadow` (aucune ombre dans ce style).
- Autre police qu'Outfit ; graisse au-dessus de 500 ; blanc pur ou noir pur ; couleur vive hors pastilles, segments de catégorie et courbes ; montants colorés.
- Tiret cadratin dans les textes.
- Interface figée : tout ce qui répond à un appui montre sa réponse.
- Un graphe SVG réduit par son `viewBox` : il se redessine à la largeur réelle de son conteneur (ResizeObserver), sinon ses textes passent sous 8 px sur mobile.
- `transform: scale` (ou `scaleX`) sur un texte pour le faire tenir : réduis le corps ou le texte.

Checklist « Verify », sur le rendu :
- Contraste mesuré : texte courant ≥ 4,5:1, grand texte ≥ 3:1, dans les deux thèmes, y compris sur la brume et dans les capsules de verre.
- Espacement : groupes serrés, séparations généreuses, plus d'espace au-dessus d'un titre qu'en dessous ; uniquement les valeurs de l'échelle. Lis les valeurs calculées.
- Typo : l'échelle ci-dessus, rien d'autre ; aucun texte qui déborde ou se coupe mal à 375, 768, 1024 et 1440.
- États : survol, focus clavier, appui, contenu réel, contrôles qui marchent.
- Surfaces du navigateur thémées (déjà dans `brume.css`) : sélection, curseur, barre de défilement, focus.
- Textes : exactement ceux de ce brief.
- Couverture : chaque élément de ce brief présent.

## Tu décides seul
Nommage des classes propres au tableau de bord, structure du code, ordre des propriétés, construction de la barre empilée et de la légende, découpage du JS. Liste ces choix dans ton rapport final.

## Demande-moi
Tout ce qui change la composition, la hiérarchie, une couleur, un espacement hors de l'échelle, un token manquant, ou qui crée un composant non prévu ici.

Pour toute décision de la liste « demande-moi », pose ta question avec ton outil de question (`ask_question`) et attends la réponse. Groupe tes questions en un seul envoi ; chacune a 2 ou 3 options, ta recommandation en premier. Les choix de la liste « tu décides seul » ne déclenchent jamais de question : liste-les dans ton rapport final.

## Vérification dans le navigateur
- Navigateur = outils `preview_*` de T3 uniquement (pas Playwright). Un serveur statique tourne sur ce dossier : `preview_open` avec `target: {kind: "environment-port", port: 3200, path: "/b-dashboard.html"}` et `reuseExistingTab: false`, puis garde ton `tabId` pour tous les appels. Fais un snapshot avant de cliquer. Ferme ton onglet à la fin.
- Avant chaque capture : `await document.fonts.ready`.
- Thème : bascule avec le bouton de l'en-tête, ou `localStorage.setItem('demain-theme','light')` puis rechargement.
- Avant de rendre : cible des 812 px mesurée à 1440 × 900 ; contrastes mesurés avec `preview_evaluate` dans les deux thèmes ; aucun débordement à 375 (`scrollWidth` = 375) ; parcours clavier complet (Tab, segmenté, graphe aux flèches, boutons ronds) ; masquer les montants et thème qui marchent ; console sans erreur ; liens logo et navigation corrects.
- Captures avec `preview_snapshot` (`save: true`) : page entière à 1440 de large (`preview_resize` en `freeform`, largeur 1440, hauteur = hauteur du document) et page entière à 375, **en clair et en sombre** (4 captures), plus une capture 1440 × 900 en sombre pour la cible « sans défiler ».

## Règles
- Ne lance aucun sous-agent.
- Rapport final, court : chemins absolus des 5 captures, mesure du bas de la rangée 2 à 1440 × 900, contrastes les plus faibles mesurés par thème, choix « tu décides seul », écarts au brief et leur raison.
