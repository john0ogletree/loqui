# Loqui

Source for **[loqui.jao.life](https://loqui.jao.life/)** — a small, dependency-free translation page. Pick a language pair, type into the left pane, and the right pane shows a word/phrase translation from a local dictionary pack. The engine handles case matching, multi-word phrases, swapping direction, and loading your own `.json` pack. Includes a themed 404 page.

| File | Purpose |
| --- | --- |
| `index.html` | App shell — UI markup, styles and the page wiring |
| `engine.js` | Translation engine (no framework, no bundler) |
| `data/*.json` | Dictionary packs, one per language pair (e.g. `eng-fra.json`) |
| `404.html` | Custom not-found page |
| `tests.html` | Test harness (kept out of the published site) |
| `social/preview.png` | Link-preview image (`og:image` / Twitter card, 1200×630) |
| `favicon.svg`, `robots.txt`, `sitemap.xml` | Icon and crawler metadata |
| `CNAME` | Custom domain: `loqui.jao.life` |

## Deploying

Deploys are a push to `main` — there is no build step:

```sh
git add -A
git commit -m "Add another language pair"
git push origin main
```

## Testing

`tests.html` is the harness — engine assertions plus iframe-driven checks of `index.html`. It isn't published, but `.github/workflows/tests.yml` runs it on every push to `main` (and on pull requests) with headless Chromium against a local static server, including the full pack sweep.

Run it locally the same way the workflow does:

```sh
npm install --no-save --no-package-lock playwright
npx playwright install chromium
node scripts/run-harness.mjs
```

Or serve the repo (`python3 -m http.server`) and open `tests.html` in a browser.

## Hosting

GitHub Pages, configured under **Settings → Pages**:

- **Source:** Deploy from a branch — **legacy build**, branch `main`, folder `/` (repo root)
- **Custom domain:** `loqui.jao.life` (also recorded in the `CNAME` file)
- **HTTPS:** enforced
- **Custom 404:** `404.html` is served for unknown paths
- **Excluded from publishing:** `_config.yml` keeps `README.md` and `tests.html` out of the published site
