# Loqui

Source for **[loqui.jao.life](https://loqui.jao.life/)** — a small, dependency-free translation page. Pick a language pair, type into the left pane, and the right pane shows a word/phrase translation from a local dictionary pack. The engine handles case matching, multi-word phrases, swapping direction, and loading your own `.json` pack.

| File | Purpose |
| --- | --- |
| `index.html` | App shell — UI markup, styles and the page wiring |
| `engine.js` | Translation engine (no framework, no bundler) |
| `data/*.json` | Dictionary packs, one per language pair (e.g. `eng-fra.json`) |
| `tests.html` | Test harness |
| `favicon.svg`, `robots.txt`, `sitemap.xml` | Icon and crawler metadata |
| `CNAME` | Custom domain: `loqui.jao.life` |

## Deploying

Deploys are a push to `main` — there is no build step:

```sh
git add -A
git commit -m "Add another language pair"
git push origin main
```

## Hosting

GitHub Pages, configured under **Settings → Pages**:

- **Source:** Deploy from a branch — **legacy build**, branch `main`, folder `/` (repo root)
- **Custom domain:** `loqui.jao.life` (also recorded in the `CNAME` file)
- **HTTPS:** enforced
- **Excluded from publishing:** `_config.yml` keeps this `README.md` out of the published site
