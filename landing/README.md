# Landing page

The public page that presents Demain, in French. It is a static site (HTML, CSS and JavaScript modules) without a build step or a dependency, and it is not part of the app: `.dockerignore` keeps this folder out of the Docker build, and nothing in `src/` imports it.

## Run it

```sh
python3 -m http.server 4173 --bind 127.0.0.1 --directory landing
```

Then open http://localhost:4173. A server is needed because browsers refuse JavaScript modules from `file://`.

## Deploy it

Publish the content of this folder as is on any static host, with `landing` as the root directory and no build command. The canonical address is `https://demain.elwen.dev/`: if the page lives elsewhere, replace it in `index.html`, `robots.txt`, `sitemap.xml` and `llms.txt`.

The page is ready once these addresses answer with the domain: `/`, `/robots.txt`, `/sitemap.xml`, `/llms.txt`, `/og.png`.

## Files

| File | Role |
| --- | --- |
| `index.html` | The whole content, metadata, JSON-LD and content security policy |
| `styles.css` | Layout and components, on the tokens of the app |
| `tokens.css`, `fonts/` | Copies of `src/app/tokens.css` and `src/app/fonts/` |
| `forecast.js` | Pure computation: amounts in cents, today as an argument |
| `main.js` | Fields, charts and page behavior |
| `images/` | Screenshots of version 0.1.0 with synthetic data (dark and light), object photos, logo |
| `og.png` | Share image, 1200 x 630 |

## What the tests check

`npm test` covers this folder (`tests/landing/`):

- the forecast, and the loan schedule against the one of `src/domain/loan.ts`;
- the copies: when the tokens or the font of the app change, the test fails until they are copied again (`cp src/app/tokens.css landing/tokens.css`);
- the questions of the page against their JSON-LD, and the presence of every file the page refers to.

## When something changes

- New release: update `softwareVersion` and `datePublished` in the JSON-LD, the version in the questions and in the caption of the screenshots, and `llms.txt`.
- Any change of the text: update `dateModified`, the date in the footer and `lastmod` in `sitemap.xml`.
