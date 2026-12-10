# Fiche de style C : pixel nocturne

Fichier à produire : `design-system-preview/redesign/c-pixel.html`

## Idée
Technique, calme, précis, comme un objet de sécurité haut de gamme. Gris presque noir et une section « papier » blanche. L'interface est **à angles vifs** (rayon 0 partout) et découpée par quatre filets verticaux fins, comme une partition. Le seul objet arrondi est **la carte du solde**, dessinée comme une carte de paiement physique en métal sombre rainuré, où une mosaïque de pixels carrés reprend le dégradé du logo, du bleu ciel en haut au sable en bas. Titres, navigation, libellés et compteurs en police bitmap capitales ; texte et montants en grotesque neutre fin. Le contraste « interface carrée / objet arrondi » est la signature.

## Thème
Un seul thème, sombre, avec une section papier (le rythme nuit / papier est un rythme de sections, pas un thème) : `color-scheme: dark`. Pas de bouton de thème.

## Tokens (à coller)
```css
:root {
  color-scheme: dark;
  --bg: oklch(0.182 0 0);                 /* #121212 */
  --paper: oklch(1 0 0);
  --fg: oklch(1 0 0);
  --fg-on-paper: oklch(0.182 0 0);
  --fg-muted: oklch(0.696 0 0);           /* #9d9d9d, sur nuit */
  --fg-muted-paper: oklch(0.50 0 0);      /* sur papier */
  --border: oklch(0.348 0 0);             /* #3a3a3a, sur nuit */
  --border-paper: oklch(0.88 0 0);
  --rule: oklch(1 0 0 / 10%);             /* filets verticaux sur nuit */
  --rule-paper: oklch(0 0 0 / 8%);
  --metal: oklch(0.235 0 0);              /* panneau mat de la carte */
  --groove-dark: oklch(0.16 0 0);
  --groove-light: oklch(0.27 0 0);
  --ring: #9ac6f8;
  --radius-object: 18px;                  /* la carte du solde, rien d'autre */
}
```
Plus les tokens `--holo-*` du brief commun. Espacements : 4, 8, 12, 16, 24, 32, 48, 64, 96. Bord de page 24 px desktop, 16 px mobile.

## Typographie
- Titres, navigation, boutons, libellés, compteurs, mois de l'axe : **Silkscreen** 400 (Google Fonts), toujours en capitales.
- Texte et montants : **Geist** 300, 400, 500 (Google Fonts).
- `<link href="https://fonts.googleapis.com/css2?family=Geist:wght@300;400;500&family=Silkscreen&display=swap" rel="stylesheet">`
- Jamais de Silkscreen pour une phrase de plus d'une ligne.

| Usage | Réglage |
|---|---|
| h1 « Aperçu » | Silkscreen 40 px desktop (28 px mobile), capitales, interligne 0.9, approche −0.02em |
| h2 de section | Silkscreen 20 px, capitales |
| nav, boutons | Silkscreen 13 px, capitales, approche +0.08em |
| libellés, mois de l'axe | Silkscreen 11 px, capitales, approche +0.06em |
| compteurs | Silkscreen avec zéro initial : « 03 », « 05 », « 07 » |
| montant du solde | Geist 300, 72 px desktop (44 px mobile), approche −0.03em, décimales en `--fg-muted` |
| montants secondaires | Geist 300, 32 px |
| texte, listes | Geist 400, 14 à 15 px, interligne 1.35, `--fg-muted` pour le secondaire |

Icônes : Phosphor **regular** (`https://unpkg.com/@phosphor-icons/web@2.1.1/src/regular/style.css`), 20 px.

## Filets et grille
- Desktop (≥ 1024 px) : quatre filets verticaux de 1 px, fixes, pleine hauteur, à 13,6 %, 37,8 %, 62,2 % et 86,4 % de la largeur, couleur `--rule` (sur la section papier : `--rule-paper`), `aria-hidden`. Ils sont la grille : la colonne de marge (0 à 13,6 %) porte les titres de section et leurs compteurs ; les trois colonnes centrales (13,6 → 37,8 → 62,2 → 86,4 %) portent le contenu, aligné aux filets avec 24 px de retrait.
- Mobile : pas de filets, une colonne, gouttière 16 px.
- Rayon 0 partout (boutons, champs, segmenté, infobulle, sections). Aucune ombre (`box-shadow` interdit).

## L'objet : la carte du solde
- Format carte de paiement, ratio 1.586, largeur 560 px à 1440 (100 % de la colonne sur mobile), rayon 18, `aria-hidden` (c'est un visuel ; les chiffres sont écrits à côté en texte).
- Panneau gauche (40 % de la largeur) : métal mat `--metal` avec un grain (bruit SVG `feTurbulence` en data URI, opacité 6 %). En haut à gauche, gravé en Silkscreen 22 px capitales, couleur `oklch(1 0 0 / 22%)` : « DEMAIN » ; en bas à gauche, gravé pareil en 44 px : « 03 » (le nombre de comptes).
- Partie droite (60 %) : **rainures verticales** en `repeating-linear-gradient(90deg, var(--groove-dark) 0 10px, var(--groove-light) 10px 12px, var(--groove-dark) 12px 14px)`, et, sur sa moitié droite, une **mosaïque de pixels carrés** (côté = hauteur de la carte / 20) posés sur une grille, disposés en grappe irrégulière comme une constellation, plus denses au centre. Couleur de chaque pixel selon sa rangée, du haut au bas : `--holo-sky`, `--holo-blue`, `--holo-aqua`, `--holo-rose`, `--holo-peach`, `--holo-sand`. Environ 40 pixels, certains à 100 %, d'autres à 70 % d'opacité. Génère-les en JS avec une graine fixe (même dessin à chaque chargement).
- Bord : 1 px `oklch(1 0 0 / 8%)`. Aucune autre décoration.

## Composition desktop 1440
- **Barre haute** (64 px, filet bas 1 px `--border`) : logo version claire (`lockup-horizontal-color-reverse.svg`) à 24 px du bord gauche. Navigation en Silkscreen 13 px capitales, alignée au départ du premier filet : APERÇU, CALENDRIER, TRANSACTIONS, COMPTES, IMPORTS, PRÉVU, SIMULATIONS. Item actif en **bloc inversé** (fond `--fg`, texte `--bg`, padding 0 10, hauteur 32) ; autres `--fg-muted`, survol `--fg`. À droite : RÉGLAGES en bouton carré icône 44 × 44 bordé `--border` (nom accessible), bouton carré œil pareil, puis bouton plein blanc « AJOUTER UNE TRANSACTION » (fond `--fg`, texte `--bg`, hauteur 44, padding 0 20). Le texte visible du bouton est en capitales via `text-transform` ; le texte source reste « Ajouter une transaction ».
- **Hero** (hauteur min 560 px, padding vertical 64) :
  - colonne de marge : vide ;
  - colonne 1 : h1 « APERÇU », date en Geist 14 px `--fg-muted`, puis libellé « DISPONIBLE AUJOURD'HUI » et le montant 72 px ; puis « FIN DE MOIS PRÉVUE » et 11 660,87 € en 32 px ; puis « Point bas du compte courant : 1 296,93 € le 28 déc. » en 14 px `--fg-muted` ;
  - colonnes 2 et 3 : la carte, centrée verticalement, légèrement inclinée (`transform: rotate(-4deg)`), statique.
  - Sous le hero, alignés sur les colonnes 1 et 2 : les deux raccourcis en blocs carrés bordés `--border` (hauteur 64, padding 0 20) : compteur Silkscreen 24 px « 07 » puis « transactions à catégoriser » en Geist 15 px, flèche `ph-arrow-right` à droite ; « 02 » « paiements à régler ». Le nom accessible du lien reste la phrase entière du brief.
- **Section « Comptes »** (filet haut 1 px `--border`, padding 64) : dans la colonne de marge, h2 « COMPTES » et le compteur « 03 » en `--fg-muted`. Les trois comptes, un par colonne centrale, chacun aligné sur son filet : nom Geist 14 `--fg-muted`, montant Geist 300 32 px, détail 13 px `--fg-muted`, puis une **jauge en pixels** : 10 carrés de 8 × 8, écart 2 px, pleins `--fg`, vides `--border` (Livret A : 4 pleins ; Livret Jeune : 10 pleins suivis de « PLEIN » en Silkscreen 11 px). Compte courant sans jauge.
- **Section papier, « Soldes de fin de mois »** (fond `--paper`, texte `--fg-on-paper`, padding 64, filets `--rule-paper`) : dans la colonne de marge, h2 et le segmenté **vertical** : trois boutons carrés empilés « 3 MOIS », « 6 MOIS », « 12 MOIS » en Silkscreen 11 px, bordés `--border-paper` ; actif en bloc inversé (fond `--fg-on-paper`, texte `--paper`), l'indicateur glisse verticalement. Phrase du brief en Geist 14 `--fg-muted-paper` en haut des colonnes. Graphe sur les trois colonnes, hauteur 340 px : couloir Épargne en haut, Comptes courants en bas, chacun nommé en Silkscreen 11 px. Courbes : Comptes courants `--fg-on-paper` 2 px, Épargne `--fg-muted-paper` 2 px, prévu en pointillé carré (`stroke-dasharray: 4 4`, `stroke-linecap: butt`), un carré de 6 px à chaque mois. Les deux séries se distinguent aussi par leur nom écrit dans le couloir, pas seulement par le gris. Mois de l'axe en Silkscreen 11 px. Repère « AUJOURD'HUI » : ligne 1 px `--fg-on-paper` et étiquette en bloc inversé. Infobulle carrée, fond `--fg-on-paper`, texte `--paper`, en-tête Silkscreen 11 px, valeurs Geist 14.
- **Section « À venir d'ici la fin du mois »** (nuit, padding 64) : colonne de marge, h2 « À VENIR » et compteur « 05 » ; le titre complet « À venir d'ici la fin du mois » reste le nom accessible du h2. Tableau aligné aux colonnes, rangées de 56 px séparées par `--border` : colonne 1 = date Silkscreen 11 « 12 DÉC. » puis libellé Geist 15 ; colonne 2 = catégorie Geist 13 `--fg-muted` (Carburant : jauge pixels 10 carrés, 5 pleins, et « reste 42,30 € sur 90,00 € ») ; colonne 3 = montant Geist 15 tabulaire, aligné à droite sur le dernier filet. Puis bouton carré bordé « VOIR LE CALENDRIER ».
- **Section « Décembre, au 10 »** (filet haut, padding 64) : colonne de marge, h2 « DÉCEMBRE, AU 10 ». Colonnes 1 et 2 : grille 2 × 2 des quatre chiffres (libellé Silkscreen 11, valeur Geist 300 32 px). Colonne 3 : la phrase en Geist 15, « Logement » en `--fg` 500, puis une barre de 20 carrés de 8 × 8 dont 9 pleins (45 %).

## Mobile 375
- Barre haute : logo, boutons carrés 44 × 44 bordés (œil, engrenage) et bouton carré plein blanc « + ».
- Une colonne : h1 et date, la carte (pleine largeur, sans inclinaison), puis les chiffres du solde, les raccourcis pleine largeur, puis les sections (le titre de section passe au-dessus de son contenu), la section papier du graphe (segmenté horizontal en 3 blocs carrés, graphe 240 px), à venir (libellé et montant sur une ligne, catégorie dessous), mois en cours (2 × 2, chiffres 24 px, phrase dessous).
- Navigation fixe en bas : barre pleine largeur fond `--bg`, filet haut `--border`, 4 onglets carrés égaux (icône 20 px au-dessus du libellé Silkscreen 10 px) ; actif en bloc inversé.

## Interdits propres à ce style
- Aucun rayon ni aucune ombre sur l'interface : seule la carte est arrondie.
- Pas de couleur du logo sur une action, un lien ou un texte : elle vit dans la carte et le logo seulement.
- Pas de Silkscreen pour un paragraphe.
- Pas de lettres éclatées sans nom accessible.
- Les compteurs ne servent qu'à des quantités réelles (comptes, éléments à venir, éléments à traiter), jamais à numéroter les sections.
