# Fiche de style B : brume graphite

Fichier à produire : `design-system-preview/redesign/b-brume.html`

## Idée
Une banque privée la nuit. Fond noir légèrement bleuté, texte gris lavande, jamais de blanc pur ni de noir pur. Une seule nappe de brume floue, faite des couleurs du logo (bleu ciel, aqua, rose, pêche), traverse le haut de l'écran en diagonale derrière le solde. Le solde est immense et fin. Pas d'ombres : la profondeur vient de la surface graphite et de capsules de verre sombre. Tout est calme, aéré, feutré. Graisse 500 au maximum.

## Thème
Un seul thème, sombre : `color-scheme: dark`. Pas de bouton de thème.

## Tokens (à coller)
```css
:root {
  color-scheme: dark;
  --bg: oklch(0.145 0.002 286);              /* #0a0a0b */
  --surface: oklch(0.213 0.008 264);         /* #17191d */
  --surface-glass: oklch(0.213 0.008 264 / 40%);
  --fg: oklch(0.854 0.012 286);              /* #ceced7, jamais de blanc pur */
  --fg-muted: oklch(0.64 0.02 277);          /* petit texte, ≥ 4,5:1 */
  --fg-dim: oklch(0.45 0.014 269);           /* seulement au-dessus de 24 px : décimales, début de phrase en deux tons */
  --line: oklch(1 0 0 / 7%);
  --line-strong: oklch(1 0 0 / 12%);
  --btn: oklch(0.854 0.012 286);             /* bouton plein = couleur du texte */
  --on-btn: oklch(0.145 0.002 286);
  --metal: linear-gradient(227deg, #373d40, #141d23 50%, #383c40);
  --ring: #9ac6f8;
  --radius-capsule: 16px;
  --radius-big: 28px;
  --blur-glass: 16px;
}
```
Plus les tokens `--holo-*` du brief commun. Espacements à 1440 : 8, 12, 16, 24, 32, 48, 64, 96. Bord de page 32 px desktop, 16 px mobile.

Couleurs de catégorie (pastilles de 8 px uniquement, jamais sur du texte ni un fond) : Logement `--holo-peach`, Abonnements `--holo-rose`, Transport `--holo-aqua`, Provision `--holo-sand`, Épargne `--holo-sky`.

## Typographie
Une seule famille : **Outfit** 300, 400, 500 (Google Fonts) : `https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500&display=swap`. Jamais au-dessus de 500.

| Usage | Réglage |
|---|---|
| montant « Disponible aujourd'hui » | 112 px à 1440 (`clamp(52px, 7.8vw, 112px)`), 300, interligne 0.9, approche −0.02em ; « ,36 € » en `--fg-dim` |
| phrase de fin de mois (deux tons) | 36 px (`clamp(24px, 2.5vw, 36px)`), 300, interligne 1.17 |
| h1 « Aperçu » | 15 px, 400, `--fg` (le solde fait le spectacle ; le h1 reste un repère discret à côté de la date) |
| h2 de section | 36 px, 300, approche −0.01em |
| grands chiffres (comptes, mois en cours) | 40 px, 300, décimales en `--fg-dim` |
| texte de liste | 17 px, 400 |
| libellés, détails, axe | 13 à 15 px, 400, `--fg-muted` |

Icônes : Phosphor **light** (`https://unpkg.com/@phosphor-icons/web@2.1.1/src/light/style.css`), 20 px. Un glyphe signe dessiné en SVG (astérisque à 6 branches, trait 2 px, 0.8em) apparaît **une seule fois** : entre « Aujourd'hui » et « Fin du mois » dans le hero (voir plus bas), `aria-hidden`.

## La brume (seule exception au « pas d'orbes »)
Une seule nappe, dans le hero, nulle part ailleurs. Un `div` en position absolue, `aria-hidden`, `pointer-events: none`, environ 1200 × 760 px, qui déborde en haut à droite de l'écran et descend en diagonale vers le centre bas du hero. Fond : 4 dégradés radiaux (`--holo-sky`, `--holo-aqua`, `--holo-rose`, `--holo-peach`) disposés le long de cette diagonale, `filter: blur(90px)`, `opacity` autour de 0.5, `mix-blend-mode: screen` si ça rend mieux. Aucune animation. Règle de contraste : sous chaque texte du hero, le fond calculé reste assez sombre pour garder ≥ 4,5:1 avec `--fg` (mesure-le) : place la nappe surtout à droite, le solde est à gauche.

## Composition desktop 1440
- **Barre haute** (72 px, pas de fond, par-dessus la brume) : logo à gauche (version claire, `lockup-horizontal-color-reverse.svg`). À droite : bouton rond 48 × 48 en verre (`--surface-glass` + `backdrop-filter: blur(16px)` + bordure 1 px `--line-strong`) avec l'œil ; puis le bouton pilule plein « Ajouter une transaction » (fond `--btn`, texte `--on-btn`, 15 px 500, hauteur 48, padding 0 24, icône `ph-plus`).
- **Hero** (hauteur min 600 px, composition aux quatre coins, la brume derrière) :
  - en haut à gauche : la date (15 px `--fg-muted`) et le h1 « Aperçu » sur la même ligne, séparés par un point médian ;
  - au milieu à gauche : « Aujourd'hui », l'astérisque SVG, « Fin du mois » en 15 px `--fg-muted` (repère des deux chiffres), puis « Disponible aujourd'hui » en 15 px `--fg-muted` et le montant géant ;
  - en bas à gauche : la phrase en deux tons, sur 2 lignes au plus : « Fin décembre, » en `--fg-dim` puis « 11 660,87 € prévus. » en `--fg` ; dessous en 15 px `--fg-muted` : « Point bas du compte courant : 1 296,93 € le 28 déc. » ;
  - en bas à droite : les deux raccourcis en **capsules de verre** empilées (rayon 16, `--surface-glass`, flou 16 px, bordure `--line-strong`, padding 20, largeur 320) : texte 17 px `--fg` + bouton rond 40 × 40 `ph-arrow-up-right` à droite. Le verre est justifié ici parce que les capsules flottent sur la brume.
  - Note : le libellé « Fin de mois prévue » du brief est porté ici par la phrase « Fin décembre, 11 660,87 € prévus. » : garde aussi « Fin de mois prévue » comme nom accessible du chiffre (`aria-label` sur la phrase).
- **Section « Comptes »** (marge haute 96 px) : h2, puis une liste (pas de cartes) : trois rangées de 96 px séparées par des filets 1 px `--line`. Par rangée : nom en 17 px à gauche et détail 13 px `--fg-muted` dessous ; au centre une jauge fine (2 px, piste `--line-strong`, remplissage `--fg`, largeur 200 px) pour Livret A (37 %) et Livret Jeune (100 % + mot « Plein » en 13 px) ; à droite le montant 40 px 300.
- **Section graphe** (marge 96) : grande carte `--surface`, rayon 28, padding 40, aucune ombre. En-tête : h2 à gauche ; segmenté à droite (piste `--surface-glass` bordée `--line-strong`, pilule ; indicateur actif pilule `--btn` avec texte `--on-btn` ; inactifs `--fg-muted` 15 px). Phrase 15 px `--fg-muted`. Graphe 340 px. Courbes 1,5 px : Épargne en `--holo-peach` (couloir haut), Comptes courants en `--holo-sky` (couloir bas) ; nom du couloir 13 px avec pastille 8 px. Aucune grille sauf la ligne de base de chaque couloir en `--line`. Mois de l'axe 13 px `--fg-muted`. Repère « Aujourd'hui » : ligne 1 px `--fg-dim` + capsule de verre 13 px. Infobulle : capsule de verre (rayon 16, `--surface-glass`, flou 16, bordure `--line-strong`), mois en 15 px, valeurs en 17 px.
- **Deux colonnes** (marge 96, colonnes 7 / 5, gouttière 64) :
  - « À venir d'ici la fin du mois » : liste de rangées de 64 px séparées par `--line`. Date 15 px `--fg-muted` (colonne de 72 px), pastille de catégorie 8 px, libellé 17 px `--fg`, catégorie 13 px `--fg-muted` dessous, montant 17 px tabulaire à droite. Carburant : jauge fine 2 px sous le détail (47 % restant en `--fg`). Virement : icône à la place du signe. Puis un lien pilule bordé `--line-strong` « Voir le calendrier » (hauteur 44).
  - « Décembre, au 10 » : grille 2 × 2 de chiffres (libellé 13 px `--fg-muted`, valeur 40 px 300), filets `--line` entre eux. Dessous, la phrase en 17 px, « Logement » en `--fg` 500 précédé de sa pastille pêche.
- **Navigation** : capsule flottante fixe, centrée, à 24 px du bas, en verre (`--surface-glass`, flou 16, bordure `--line-strong`), hauteur 56, padding 6, pilule. Items : icône + libellé 14 px 400 `--fg-muted`, hauteur 44, padding 0 16. Actif (Aperçu) : pilule pleine `--btn`, texte `--on-btn`. Après un filet vertical : Réglages en bouton icône seul (nom accessible). Garde 120 px de marge sous le contenu pour la capsule.

## Mobile 375
- Barre haute : logo, puis boutons ronds 44 × 44 en verre (œil, engrenage) et bouton rond plein `--btn` « + ».
- Hero : la brume réduite (environ 600 × 500, même diagonale, débord en haut à droite), date · h1, repère « Aujourd'hui », astérisque SVG, « Fin du mois », « Disponible aujourd'hui », montant 52 px, phrase en deux tons 24 px, point bas 15 px. Raccourcis : capsules de verre pleine largeur empilées.
- Sections empilées, h2 à 28 px, gouttière 16 : comptes en liste (montant 28 px sous le nom, jauge dessous), graphe dans la carte (rayon 24, padding 20, hauteur 240, segmenté sous le titre), à venir, mois en cours (2 × 2, chiffres 28 px).
- Navigation : capsule de verre fixe à 16 px du bas, largeur `calc(100% - 32px)`, 4 items icône 22 px au-dessus du libellé 11 px ; actif en pilule `--btn`.

## Interdits propres à ce style
- Pas de blanc pur ni de noir pur.
- Une seule brume, dans le hero. Aucun autre dégradé, halo ou orbe, nulle part.
- Pas de graisse au-dessus de 500.
- Pas de couleur vive hors des pastilles de catégorie et des deux courbes ; montants sans couleur, avec leur signe.
- Aucune ombre (`box-shadow` interdit) : surface graphite et verre seulement.
- Pas de texte `--fg-dim` en dessous de 24 px.
