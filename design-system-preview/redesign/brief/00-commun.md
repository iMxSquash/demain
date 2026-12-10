# Maquettes « Aperçu » de Demain : brief commun

Lis ce fichier en entier, puis ta fiche de style (son chemin est dans ta tâche). En cas de conflit, ta fiche de style l'emporte sur ce fichier.

## Contexte
Demain est une app web de budget personnel, auto-hébergée, pour une seule personne. Elle regarde vers l'avant : les vues principales montrent les soldes réels et les éléments planifiés datés, jamais d'estimation. On redessine toute l'app dans un style fintech très haut de gamme. Trois maquettes de l'écran d'accueil « Aperçu » sont faites en parallèle, une par style, par trois agents : même contenu, même structure UX, style différent. Tu ne fais que la tienne et tu ne touches pas aux deux autres fichiers.

## Livrable
- Un seul fichier HTML autonome, au chemin donné par ta fiche, dans `design-system-preview/redesign/`. CSS et JS inline, JS vanilla.
- Ressources externes autorisées, et seulement celles-ci : les polices de ta fiche (Google Fonts, ou Fontshare si ta fiche le dit) et les icônes Phosphor `https://unpkg.com/@phosphor-icons/web@2.1.1/src/<graisse>/style.css` (graisses dans ta fiche). Aucun framework, aucune autre dépendance.
- Responsive de 375 à 1440 px, sans scroll horizontal à 375.
- Ne modifie aucun autre fichier du repo. Pas de commit, pas de git.

## Logo
Lis `design-system-preview/identity/logo/lockup-horizontal-color.svg` (sur fond clair) ou `lockup-horizontal-color-reverse.svg` (sur fond sombre) et colle son contenu inline. Hauteur 28 px sur desktop, 24 px sur mobile, `role="img"` et `aria-label="Demain"`. Si tu l'insères deux fois, rends les `id` des dégradés uniques. Le dégradé de son demi-disque est la seule chose gardée de l'ancienne identité : c'est la base de couleur de toute la maquette. Déclare ces tokens :

```css
--holo-sky: #6eb1f8;   /* oklch(0.745 0.124 251) */
--holo-blue: #9ac6f8;  /* oklch(0.813 0.085 252) */
--holo-aqua: #bbebf6;  /* oklch(0.910 0.051 213) */
--holo-rose: #f2cee1;  /* oklch(0.887 0.047 345) */
--holo-peach: #f1b28d; /* oklch(0.813 0.089 52) */
--holo-sand: #f9e1cf;  /* oklch(0.925 0.036 59) */
```

## Contenu : texte réel, mot pour mot, données synthétiques
Nombres au format français : espace fine insécable U+202F pour les milliers, virgule décimale, espace insécable U+00A0 avant « € », vrai signe moins U+2212 « − » pour les sorties, « + » pour les entrées. `font-variant-numeric: tabular-nums` sur tout montant.

**Navigation**, dans cet ordre : Aperçu (page courante), Calendrier, Transactions, Comptes, Imports, Prévu, Simulations, puis Réglages. Sur mobile, la barre du bas ne garde que Aperçu, Calendrier, Comptes, Simulations ; Réglages passe en bouton icône (engrenage) dans l'en-tête.

**Action principale** : « Ajouter une transaction ». Sur mobile, bouton icône « + » avec `aria-label="Ajouter une transaction"`.

**Bouton « Masquer les montants »** : icône œil (`ph-eye` / `ph-eye-slash`), `aria-pressed`, nom accessible « Masquer les montants », qui devient « Afficher les montants » quand il est actif. Actif : tous les montants sont floutés (`filter: blur(7px)`) et marqués `aria-hidden="true"`.

**Titre de page** (le seul h1) : « Aperçu ». **Date** : « Jeudi 10 décembre 2026 ».

**Bloc 1, solde** (porte le dégradé du logo, voir ta fiche) :
- « Disponible aujourd'hui » : 12 482,36 €
- « Fin de mois prévue » : 11 660,87 €
- « Point bas du compte courant : 1 296,93 € le 28 déc. »

**Raccourcis à traiter** : deux liens d'action compacts, pas des cartes.
- « 7 transactions à catégoriser »
- « 2 paiements à régler »

**Bloc 2, « Comptes »** (h2) :

| Compte | Solde | Détail |
|---|---|---|
| Compte courant | 2 318,42 € | Fin de mois prévue 1 296,93 € |
| Livret A | 8 563,94 € | Plafond 22 950,00 € (rempli à 37 %) |
| Livret Jeune | 1 600,00 € | Plein · déborde vers Livret A |

Le plafond se lit avec une jauge et des mots (« Plein »), jamais par la couleur seule.

**Bloc 3, « Soldes de fin de mois »** (h2), le graphe :
- Phrase sous le titre : « Valeurs réelles jusqu'à novembre, puis éléments planifiés datés. Rien d'autre n'est estimé. »
- Contrôle segmenté, légende accessible « Mois à venir » : « 3 mois », « 6 mois » (actif par défaut), « 12 mois ». Le choix change le nombre de mois prévus affichés.
- Deux séries, « Comptes courants » et « Épargne ». Leurs ordres de grandeur diffèrent (2 000 contre 10 000) : dessine deux couloirs empilés dans le même SVG, qui partagent l'axe des mois, chacun avec sa propre échelle verticale et son nom écrit dans le couloir (Épargne en haut, Comptes courants en bas). Pas de double axe. Courbes lissées (monotone). Réel en trait plein, prévu en pointillé. Repère vertical « Aujourd'hui » entre novembre et décembre.
- Données (€, solde de fin de mois) :

| Mois | Comptes courants | Épargne | Nature |
|---|---|---|---|
| juin 2026 | 1 840 | 8 900 | Réel |
| juil. | 2 105 | 9 100 | Réel |
| août | 1 512 | 9 300 | Réel |
| sept. | 1 986 | 9 500 | Réel |
| oct. | 2 240 | 9 764 | Réel |
| nov. | 2 765 | 9 964 | Réel |
| déc. | 1 297 | 10 364 | Prévu, daté |
| janv. 2027 | 2 284 | 10 564 | Prévu, daté |
| févr. | 2 410 | 10 764 | Prévu, daté |
| mars | 2 395 | 10 964 | Prévu, daté |
| avr. | 2 520 | 11 164 | Prévu, daté |
| mai | 2 610 | 11 364 | Prévu, daté |

  3 mois = déc. à févr. ; 6 mois = déc. à mai ; 12 mois = déc. 2026 à nov. 2027 (après mai : comptes courants +100 par mois, épargne +200 par mois). Les six mois réels restent toujours affichés.
- Lecture au survol et au clavier : le graphe prend le focus (`tabindex="0"`), flèches gauche et droite pour changer de mois, Échap pour masquer. Infobulle : mois, nature (« Réel » ou « Prévu, daté »), les deux valeurs avec leur nom.
- Accessibilité : le SVG a `role="img"` et `aria-label="Soldes de fin de mois des comptes courants et de l'épargne"` ; un tableau de données en `.sr-only` juste après, avec les mêmes valeurs.

**Bloc 4, « À venir d'ici la fin du mois »** (h2) :

| Date | Libellé | Catégorie ou détail | Montant |
|---|---|---|---|
| 12 déc. | Loyer | Logement | −720,00 € |
| 12 déc. | Streaming musical | Abonnements | −10,99 € |
| 15 déc. | Assurance auto | Transport | −48,20 € |
| 15 déc. | Carburant | Provision · reste 42,30 € sur 90,00 € (jauge : 47 % restant) | −42,30 € |
| 28 déc. | Virement vers Livret A | Épargne | 200,00 € (virement interne : sans signe, icône `ph-arrows-left-right`) |

Lien en bas du bloc : « Voir le calendrier ».

**Bloc 5, « Décembre, au 10 »** (h2) :
- « Entrées » : +2 140,00 €
- « Sorties » : −1 586,58 €
- « Net du mois » : +553,42 €
- « Épargne du mois » : +200,00 €
- Phrase : « La plus grosse sortie vient de Logement : 45 % des sorties. » (« Logement » mis en valeur comme le dit ta fiche.)

Aucun autre bloc. Pas de simulation sur cet écran : les vues principales ne montrent que du réel et du planifié daté.

## UX commune
- Ordre de lecture : solde (où j'en suis, où j'en serai) → raccourcis à traiter → comptes → graphe → à venir → mois en cours. La composition desktop exacte est dans ta fiche.
- Mobile 375 : une colonne dans cet ordre, gouttière 16 px, en-tête (logo, œil, engrenage, +), barre de navigation fixe en bas ; le contenu garde assez de marge basse pour ne jamais passer sous la barre.

## États interactifs à câbler
- Contrôle segmenté du graphe.
- Masquer les montants.
- Infobulle du graphe (survol et clavier).
- Survol seulement sous `@media (hover: hover) and (pointer: fine)` ; appui `:active` en `transform: scale(0.97)` 120 ms ease-out ; focus visible sur tout contrôle (anneau 2 px, décalage 2 px, couleur `--ring` de ta fiche).
- Lien d'évitement « Aller au contenu », visible au focus.
- Thème : voir ta fiche (clair et sombre avec bouton, ou un seul thème).

## Motion : décidée, n'en ajoute pas
- Aucune animation d'entrée : tout est visible dès le chargement.
- Indicateur du segmenté : glisse en 200 ms, `cubic-bezier(0.23, 1, 0.32, 1)`, sur `transform`.
- Changement d'horizon : la partie prévue des courbes réapparaît en fondu de 160 ms.
- Infobulle : opacité 120 ms ease-out.
- Masquer les montants : transition du flou en 180 ms ease-out.
- `@media (prefers-reduced-motion: reduce)` : toutes les durées à 0 ms, fondus compris.

## Accessibilité (WCAG 2.2 AA)
`lang="fr"`, un seul h1, `header` / `nav` / `main`, un h2 par bloc, `aria-current="page"` sur Aperçu, `aria-pressed` sur les bascules. Texte ≥ 4,5:1 ; ≥ 3:1 seulement au-dessus de 24 px (ou 18,67 px en gras). Cibles ≥ 44 × 44 px sur mobile, ≥ 24 × 24 px sur desktop. Aucune information par la couleur seule : signes, mots, icônes.

## Garde-fous (critères de ma revue finale, recopiés)
Interdits :
- Fond de page en dégradé, maillage ou orbes lumineux, quelle que soit la teinte, sauf l'exception écrite dans ta fiche.
- Sur-titre ou kicker au-dessus d'un titre.
- Numéros de section (01 / 02 / 03) ; un compteur qui porte une information (nombre de comptes) reste permis si ta fiche le prévoit.
- Texte en dégradé.
- Cartes imbriquées ; bordure colorée gauche ou droite de plus de 1 px.
- Emoji ; caractères Unicode à la place d'icônes. Icônes Phosphor uniquement, une seule graisse (plus la graisse `fill` pour un état actif si ta fiche le dit).
- Ombre dure décalée sans flou ; halo coloré sans décalage. Ombres seulement là où ta fiche les prévoit.
- Autres polices que celles de ta fiche ; police système comme voix de titre.
- Tiret cadratin dans les textes.
- Grille de cartes identiques comme structure de page ; bento par réflexe.
- Interface figée : tout ce qui répond à un appui montre sa réponse (état pressé, actif, focus).
- Cible interactive de moins de 24 × 24 px.

Checklist « Verify », à contrôler sur le rendu :
- Contraste : texte courant et placeholder ≥ 4,5:1, grand texte ≥ 3:1. Sur une surface colorée, le texte secondaire se teinte depuis cette teinte ou depuis le texte principal, jamais un gris neutre.
- Profondeur : une ombre a un décalage et un flou doux.
- Espacement : groupes serrés, séparations généreuses, plus d'espace au-dessus d'un titre qu'en dessous. Lis les valeurs calculées.
- Typo : texte courant ≤ 75 caractères par ligne, titre d'affichage ≤ 6 rem, approche ≥ −0.04em, échelle et graisses nettement distinctes. Teste le vrai texte à chaque largeur et corrige ce qui déborde.
- États : survol, désactivé, focus clavier, contenu réel, contrôles qui marchent, composition responsive.
- Surfaces du navigateur thémées depuis la palette : `::selection`, `caret-color`, `scrollbar-color`, anneaux de focus, `text-underline-offset`, chiffres tabulaires.
- Textes : la langue du produit, mot pour mot ; chaque contrôle nomme son action.
- Couverture : chaque élément de ce brief présent et trouvable en quelques secondes.

## Tu décides seul
Nommage des classes, structure du code, ordre des propriétés, construction du SVG du graphe, méthode de lissage, technique du flou, découpage du JS. Liste ces choix dans ton rapport final.

## Demande-moi
Tout ce qui change la composition, la hiérarchie, une couleur, un espacement hors de l'échelle de ta fiche, ou qui crée un composant non prévu.

Pour toute décision de la liste « demande-moi », pose ta question avec ton outil de question (`ask_question`) et attends la réponse. Groupe tes questions en un seul envoi ; chacune a 2 ou 3 options, ta recommandation en premier. Les choix de la liste « tu décides seul » ne déclenchent jamais de question : liste-les dans ton rapport final.

## Vérification dans le navigateur
- Navigateur = outils `preview_*` de T3 uniquement (pas Playwright). Un serveur statique tourne déjà sur ce dossier : `preview_open` avec `target: {kind: "environment-port", port: 3200, path: "/<ton fichier>.html"}` et `reuseExistingTab: false`, puis garde ton propre `tabId` pour tous les appels (deux autres agents travaillent en même temps). Fais un snapshot avant de cliquer. Ferme ton onglet à la fin.
- Avant de rendre : contrastes mesurés avec `preview_evaluate`, aucun débordement à 375, parcours clavier complet (Tab, segmenté, graphe aux flèches), les trois interactions marchent, console sans erreur.
- Captures avec `preview_snapshot` (`save: true`) : page entière à 1440 de large (`preview_resize` en `freeform`, largeur 1440, hauteur = hauteur du document, 3840 au maximum) et page entière à 375 de large, dans chaque thème prévu par ta fiche.

## Règles
- Ne lance aucun sous-agent.
- Rapport final, court : chemins absolus des captures, liste des choix « tu décides seul », écarts à la fiche et leur raison, contrastes mesurés les plus faibles.
