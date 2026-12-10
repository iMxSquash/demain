# Fiche de style A : encre iridescente

Fichier à produire : `design-system-preview/redesign/a-encre.html`

## Idée
Un outil financier clair, net et dense, comme un terminal de banque privée. Blanc sur gris très pâle, texte encre, l'action est **encre** (graphite). Un seul bleu, tiré du bleu ciel du logo, sert à la sélection et aux données, jamais à un bouton. Le dégradé du logo n'apparaît que dans **une** surface par écran : la carte du solde, comme une carte bancaire irisée. Tout le reste est sobre. Le luxe vient de la précision : chiffres tabulaires, décimales en gris, filets fins, textures discrètes (code-barres, hachures).

## Thèmes
Clair et sombre. Thème initial = `prefers-color-scheme`, puis un bouton icône dans l'en-tête (`ph-moon` / `ph-sun`, `aria-pressed`, nom « Thème sombre ») bascule `data-theme` sur `<html>`. Aucune transition au changement de thème.

## Tokens (à coller)
```css
:root {
  --bg: oklch(0.974 0.004 285);
  --card: oklch(1 0 0);
  --fg: oklch(0.19 0.01 275);
  --fg-muted: oklch(0.50 0.012 275);
  --fg-faint: oklch(0.62 0.01 275);       /* décimales, seulement sur un montant de 24 px ou plus */
  --border: oklch(0.925 0.004 285);
  --primary: oklch(0.22 0.006 285);
  --primary-hover: oklch(0.30 0.006 285);
  --on-primary: oklch(0.99 0 0);
  --accent: oklch(0.54 0.20 251);         /* bleu ciel du logo, assombri */
  --accent-soft: oklch(0.94 0.03 251);
  --positive: oklch(0.64 0.12 172);
  --positive-text: oklch(0.50 0.09 172);
  --negative: oklch(0.62 0.22 12);
  --negative-text: oklch(0.53 0.19 12);
  --warning: oklch(0.72 0.17 58);
  --hatch: oklch(0.91 0.004 285);
  --ring: oklch(0.54 0.20 251);
  --on-holo: oklch(0.19 0.01 275);        /* texte sur le dégradé, dans les deux thèmes */
  --on-holo-muted: oklch(0.38 0.04 260);  /* texte secondaire sur le dégradé, teinté */
  --shadow-lift: 0 24px 60px -20px oklch(0.30 0.03 280 / 18%);
  --radius-badge: 6px;
  --radius-control: 10px;
  --radius-card: 12px;
  --radius-hero: 20px;
}
:root[data-theme="dark"] {
  --bg: oklch(0.145 0.004 285);
  --card: oklch(0.205 0.004 285);
  --fg: oklch(0.97 0 0);
  --fg-muted: oklch(0.70 0 0);
  --fg-faint: oklch(0.56 0 0);
  --border: oklch(1 0 0 / 9%);
  --primary: oklch(0.97 0 0);
  --primary-hover: oklch(0.88 0 0);
  --on-primary: oklch(0.19 0.01 275);
  --accent: oklch(0.68 0.16 251);
  --accent-soft: oklch(0.30 0.07 251);
  --positive-text: oklch(0.76 0.12 172);
  --negative-text: oklch(0.72 0.16 12);
  --hatch: oklch(1 0 0 / 6%);
  --ring: oklch(0.68 0.16 251);
  --shadow-lift: 0 24px 60px -20px oklch(0 0 0 / 60%);
}
```
Plus les tokens `--holo-*` du brief commun. Espacements : base 4 px (4, 8, 12, 16, 20, 24, 32, 40, 48).

## Typographie
Une seule famille : **Switzer** (Fontshare) : `<link rel="stylesheet" href="https://api.fontshare.com/v2/css?f[]=switzer@400,500,600&display=swap">`. Jamais de graisse 700.

| Usage | Réglage |
|---|---|
| h1 « Aperçu » | 24 px, 500, approche −0.02em |
| date au-dessus du h1 | 13 px, 400, `--fg-muted` |
| h2 de carte | 15 px, 500 |
| montant du solde | 56 px desktop (40 px mobile), 500, approche −0.03em, interligne 1 ; décimales et « € » en `--fg-faint` (sur le dégradé : `--on-holo-muted`) |
| montants secondaires (fin de mois, flux) | 28 px, 500, décimales en `--fg-faint` |
| texte et montants de liste | 14 px, 400 / 500 |
| libellés, détails | 12 px, 400, `--fg-muted` |
| mois de l'axe | 11 px, 500, capitales, approche +0.04em |

Icônes : Phosphor **light** (`https://unpkg.com/@phosphor-icons/web@2.1.1/src/light/style.css`), 20 px ; l'item de navigation actif prend la graisse **fill** (`.../src/fill/style.css`).

## Composition desktop 1440
- **Sidebar** 272 px à gauche, fixe, fond `--bg`, filet 1 px `--border` à droite, padding 20 px. En haut le logo. Puis les 7 items de navigation : hauteur 40 px, rayon 10, icône 20 px + libellé 14 px 500, couleur `--fg-muted`. Actif (Aperçu) : fond `--accent-soft`, texte et icône `--accent`, icône en fill. Survol : fond `color-mix(in oklch, var(--fg) 5%, transparent)`. En bas de la sidebar, après un filet : Réglages (même style d'item).
- **Contenu** : padding 32 px, largeur max 1104 px (12 colonnes de 70 px, gouttière 24 px), aligné à gauche après la sidebar.
- **En-tête du contenu** (une rangée) : à gauche la date puis le h1 dessous. À droite, dans l'ordre : bouton icône œil, bouton icône thème (40 × 40, rayon 10, fond `--card`, bordure `--border`), puis les deux raccourcis en boutons blancs (hauteur 40, rayon 10, fond `--card`, bordure `--border`, 14 px 500, icône + texte + badge compteur à droite du texte : rayon 6, fond `--accent-soft`, texte `--accent`, 12 px 600 ; le texte du bouton reste le texte réel du brief), puis le bouton encre « Ajouter une transaction » (hauteur 40, rayon 10, fond `--primary`, texte `--on-primary`, icône `ph-plus`, liseré `inset 0 1px 0 oklch(1 0 0 / 18%)`, survol `--primary-hover`). Si la rangée ne tient pas, les raccourcis passent sous le h1.
- **Rangée 1** (marge haute 24 px) : carte du solde sur 8 colonnes, carte « Comptes » sur 4.
  - Carte du solde : rayon 20, padding 28, hauteur min 232 px, ombre `--shadow-lift`, fond = le dégradé du logo, dense en haut à droite, fondu vers le clair en bas à gauche, **identique dans les deux thèmes**, texte toujours `--on-holo` :
    ```css
    background:
      radial-gradient(60% 90% at 100% 0%, var(--holo-sky) 0%, transparent 70%),
      radial-gradient(45% 70% at 72% 8%, var(--holo-rose) 0%, transparent 70%),
      radial-gradient(40% 60% at 95% 70%, var(--holo-peach) 0%, transparent 72%),
      radial-gradient(50% 70% at 45% 0%, var(--holo-aqua) 0%, transparent 70%),
      linear-gradient(180deg, var(--holo-sand) 0%, oklch(0.985 0.006 80) 80%);
    ```
    En haut à gauche « Disponible aujourd'hui » (13 px, `--on-holo-muted`), dessous le montant 56 px. En bas, séparés par un filet 1 px `oklch(0.19 0.01 275 / 12%)`, deux blocs côte à côte : « Fin de mois prévue » (12 px) + 11 660,87 € (28 px) ; et l'icône `ph-arrow-down-right` + « Point bas du compte courant : 1 296,93 € le 28 déc. » (14 px). Grain très léger possible (bruit SVG à 4 %), rien d'autre dessus.
  - Carte « Comptes » : rayon 12, fond `--card`, aucune ombre (blanc sur gris), bordure 1 px `--border` en sombre seulement. En-tête 52 px (h2 + bouton icône `ph-plus` 32 × 32 rayon 8 « Ajouter un compte ») puis filet 1 px. Trois rangées de 64 px : nom 14 px 500 + détail 12 px dessous, montant 14 px 500 à droite. Livret A et Livret Jeune : jauge de 4 px sous le détail, piste `--border`, remplissage `--accent` (37 % et 100 %) ; pour le Livret Jeune, le mot « Plein » fait partie du détail.
- **Rangée 2** (marge 24) : carte graphe sur 8 colonnes, carte « À venir d'ici la fin du mois » sur 4.
  - Carte graphe : en-tête avec h2 à gauche, segmenté à droite (piste fond `--bg`, rayon 10, hauteur 36, padding 3 ; indicateur actif fond `--primary`, texte `--on-primary`, rayon 8 ; inactifs `--fg-muted` 13 px 500). Phrase 12 px `--fg-muted` sous le titre. Graphe hauteur 280 px. Couloir Épargne en haut (courbe `--positive`, 1,5 px), couloir Comptes courants en bas (courbe `--accent`, 1,5 px) ; nom de chaque couloir en 12 px dans son coin haut gauche, avec une pastille de sa couleur. Lignes de grille verticales pointillées (1 px, `--border`, `stroke-dasharray: 2 4`) à chaque mois. Zone prévue couverte de **hachures obliques à 45°** (`repeating-linear-gradient` ou `<pattern>`, traits 1 px `--hatch` tous les 6 px). Repère « Aujourd'hui » : ligne verticale 1 px `--fg` + étiquette pilule encre 11 px en haut. Le mois survolé ou focalisé passe en `--fg` sur l'axe. Infobulle : fond `--card`, rayon 10, bordure `--border`, ombre `--shadow-lift`, en-tête avec `ph-calendar-blank` + mois, deux lignes pastille + nom + valeur alignée à droite, nature en 12 px `--fg-muted`.
  - Carte « À venir » : rangées de 56 px. À gauche une puce date carrée 40 × 40, rayon 10, fond `--bg` : jour 15 px 600 au-dessus, mois 10 px capitales `--fg-muted`. Puis libellé 14 px 500 et catégorie 12 px. Montant 14 px 500 à droite (sorties avec « − », pas en rouge ; seule la couleur de texte `--fg`). Ligne Carburant : sous le détail, une **jauge code-barres** : 30 barres de 2 px de large espacées de 3 px, hauteur 12 px ; les 14 premières (part restante, 47 %) en `--accent`, les autres en `--border`. Ligne Virement : l'icône remplace le signe. Pied : bouton pleine largeur blanc bordé « Voir le calendrier » (hauteur 40, rayon 10).
- **Rangée 3** (marge 24) : carte « Décembre, au 10 » sur 12 colonnes. À gauche, deux colonnes « Entrées » et « Sorties » : libellé 12 px, montant 28 px, puis une **barre de flux** de 12 px de haut, rayon 6 : Entrées = un segment en dégradé de `--accent` vers `oklch(0.70 0.12 240)` ; Sorties = segment Logement (45 %, `--negative`), segment Courses (22 %, `--warning`), un bloc `--border` (reste), puis une queue code-barres de 8 barres. Dessous, la phrase du brief en 13 px avec « Logement » en `--negative-text` 500. À droite, séparés par un filet vertical, « Net du mois » et « Épargne du mois » en 28 px.

## Mobile 375
- Pas de sidebar. L'en-tête de page porte le dégradé à la place de la carte : une zone haute de 320 px environ, fond = le même dégradé que la carte du solde mais qui se fond dans `--bg` en bas (`linear-gradient` final vers `var(--bg)`), sans rayon. Dedans : rangée logo + boutons icône (œil, engrenage, « + » encre), 44 × 44 ; puis date, h1, « Disponible aujourd'hui », montant 40 px, et les deux lignes fin de mois et point bas. Texte `--on-holo` (en sombre aussi, puisque le haut du dégradé est clair : assure-toi que le texte reste sur la partie claire, la fonte vers `--bg` commence sous le dernier texte).
- Raccourcis : deux boutons pilule blancs bordés côte à côte (ou en défilement horizontal s'ils ne tiennent pas), hauteur 44.
- Puis les cartes empilées (rayon 12, gouttière 12) : Comptes, graphe (hauteur 220, segmenté sous le titre), À venir, Décembre au 10 (les deux barres de flux l'une sous l'autre, puis Net et Épargne côte à côte).
- **Dock** : pilule encre flottante (`--primary`, texte `--on-primary`), fixe à 16 px du bas, largeur `calc(100% - 32px)`, hauteur 64, ombre `0 12px 32px oklch(0.184 0.008 286 / 24%)`. Quatre items icône 22 px. L'item actif s'élargit en pilule `--accent` (texte blanc, icône fill + libellé « Aperçu » 13 px 500). Les autres : icône seule à 70 % d'opacité, nom accessible.

## Interdits propres à ce style
- Pas de bouton principal en `--accent` : l'action est encre ; l'accent dit « sélection » et « donnée ».
- Pas de serif.
- Le dégradé du logo seulement dans la carte du solde (et l'en-tête mobile qui la remplace) : jamais en fond de page desktop, jamais ailleurs.
- Pas de texte blanc sur le dégradé.
- Pas de teinte vive sur un texte de moins de 18 px : utilise les variantes `-text`.
- Pas de hausse, baisse ou statut par la seule couleur : signe, mot ou flèche.
- Cartes sans ombre (sauf la carte du solde, l'infobulle et le dock).
