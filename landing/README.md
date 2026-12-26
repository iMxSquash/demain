# Landing page

The public page that presents Demain, in French. It is a static site (HTML, CSS and JavaScript modules) without a build step or a dependency, and it is not part of the app: `.dockerignore` keeps this folder out of the Docker build, and nothing in `src/` imports it.

## Run it

```sh
python3 -m http.server 4173 --bind 127.0.0.1 --directory landing
```

Then open http://localhost:4173. A server is needed because browsers refuse JavaScript modules from `file://`.

## Deploy it

Publish the content of this folder as is on any static host, with `landing` as the root directory and no build command. The canonical address is `https://demain.elwen.dev/`: if the page lives elsewhere, replace it in `index.html`, `robots.txt`, `sitemap.xml` and `llms.txt`.

On Vercel, import the repository with `landing` as the root directory. `vercel.json` sets the response headers (the page can only be framed by `elwen.dev`) and skips the build when a push changes nothing in this folder. `elwen.dev` is managed outside Vercel, so add the `CNAME` record for `demain` that Vercel shows.

The page is ready once these addresses answer with the domain: `/`, `/robots.txt`, `/sitemap.xml`, `/llms.txt`, `/og.png`.

## Files

| File | Role |
| --- | --- |
| `index.html` | The whole content, metadata, JSON-LD and content security policy |
| `styles.css` | Layout and components, on the tokens of the app |
| `tokens.css`, `fonts/` | Copies of `src/app/tokens.css` and `src/app/fonts/` |
| `forecast.js` | Pure computation: amounts in cents, today as an argument |
| `main.js` | Fields, charts and page behavior |
| `motion.js` | The motions CSS cannot run alone: curves that follow the figures |
| `images/` | Screenshots of version 0.1.0 with synthetic data (dark and light), object photos, logo |
| `og.png` | Share image, 1200 x 630 |

## Motion

The page uses the durations and curves of `tokens.css`, and few gestures, each with one job:

| Gesture | Where | Why |
| --- | --- | --- |
| Lift: a soft edge uncovers the element from left to right | Charts, screenshots, the server photo, once, when they come into view | The future comes out of the mist, in the direction of time |
| Glide: the lines move from their last place to the new one | Both charts, when a figure or a choice changes | Shows the effect of what the visitor has just typed |
| Clear: a short blur that goes away | The month-end figure on arrival, and every answer a choice replaces | Same gesture as "Hide amounts" in the app |
| Light: the tone rises to full | Section titles, the situation at the height of the eyes | Guides the reading; the text is readable all along |
| Point: the hover tone runs through the fields once | The figures of the first sentence | Shows what can be changed |

The navigation mark slides, a ring marks the lowest point once, the answers to the questions unfold, and a band passes over the command once it is copied.

Rules, from `design-system-preview/identity/DESIGN.md` (sections 6 and 22): the mist never moves, a figure never counts up, nothing loops and nothing follows the scroll position. One exception to the 600 ms limit of the app: the lift takes 1200 ms (900 ms on phones), because this page is seen once and the line is its message.

Nothing is hidden without JavaScript, on paper or with `prefers-reduced-motion: reduce`, which turns every motion off. The lines move by their attributes and not in CSS, because Safari parses the `d` property without applying it.

## What the tests check

`npm test` covers this folder (`tests/landing/`):

- the forecast, and the loan schedule against the one of `src/domain/loan.ts`;
- the path between two drawings of a line;
- the copies: when the tokens or the font of the app change, the test fails until they are copied again (`cp src/app/tokens.css landing/tokens.css`);
- the questions of the page against their JSON-LD, and the presence of every file the page refers to.

## When something changes

- New release: update `softwareVersion` and `datePublished` in the JSON-LD, the version in the questions and in the caption of the screenshots, and `llms.txt`.
- Any change of the text: update `dateModified`, the date in the footer and `lastmod` in `sitemap.xml`.
