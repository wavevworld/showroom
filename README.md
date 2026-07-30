# showroom

Micro-showcase of vintage synthesizers picked from Japanese auctions —
[music.akebono.world](https://music.akebono.world). A static [Zola](https://www.getzola.org)
site: every card links to the item's page; from there the buy button leads to the
order form on the main company site, and the "Item link" points at the original
marketplace listing.

## Stack

- [Zola](https://www.getzola.org) v0.22.1 (pinned in the Dockerfile), no theme —
  fully custom templates and styles (AKEBONO SHOP design, Inter self-hosted)
- Client-side search, catalog filters and the item gallery are a single
  dependency-free script (`static/showroom.js`); everything degrades gracefully
  without JS
- DigitalOcean App Platform, static site built from the Dockerfile;
  push to `main` → auto build & deploy

## Layout

```
content/items/<slug>/   live lot: index.md + photos (01.jpg, 02.jpg, ...)
content/sold/<slug>/    archived lot: index.md + thumb.jpg
content/how-to.md       buying instructions page
templates/              all templates (base, catalog, item, sold, page, 404)
sass/main.scss          the whole design; palette variables at the top
static/fonts/           Inter TTFs (@font-face, self-hosted)
static/showroom.js      search + filters + gallery, vanilla JS
sold.sh                 archives sold lots (see below)
```

A lot's `index.md` carries the lot data in `[extra]`: `price_current`,
`price_buyout`, `source_url` (the original marketplace listing, shown as
"Item link" on the item page), plus `brand`, `category`, `condition`
(`"new"`/`"used"`), `bids` and `time_left` (e.g. `"2 days"`). Brand and category
feed the sidebar filters (the lists are generated from the actual lots, so a new
value shows up automatically); condition renders the card badge; bids and
time_left are shown as-is and go stale between updates — refresh them together
with the prices. The `≈ $` prices and the header currency plaque come from the
build-time exchange rate — see "Exchange rate" below. The short description lives
in the `description` front-matter field — it feeds the card, the item page, the meta/og tags
and the JSON-LD product markup; the page body is optional longer text for the item
page. Keep prices in the `¥1,234,567` form so the JSON-LD price parsing stays valid.
Photos are picked up automatically: the first image by filename is the card cover,
all images form the gallery on the item page.

## Exchange rate

- No rate is stored anywhere in the repo — templates fetch the mid-market JPY
  rate for every currency listed in `[[extra.currencies]]` in `config.toml` at
  build time (`load_data`; currently [Frankfurter](https://frankfurter.dev), the
  ECB daily fix, keyless). Each entry carries `code`, `sign`, `flag` and its API
  `url`; the first entry (USD) is the default. Adding a currency is one more
  config block — no code changes. The sources are fixed in the config on
  purpose; don't switch them casually.
- Per currency, one number drives everything: the header plaque (`base.html`)
  and every `≈` conversion (the `approx` macro in `macros.html`, used by the
  catalog cards and the item pages) read the same fetched value, so all cards
  stay consistent by construction — there is nothing to sync by hand.
- All currencies are baked into the HTML, one visible at a time (`is-active`):
  the header selector switches them client-side (`showroom.js`) and remembers
  the choice in `localStorage`; without JS the default currency shows and the
  site stays fully usable.
- Freshness equals deploy cadence: the rates are baked in at build time and stay
  frozen between deploys. Any push re-bakes them, so the weekly lot cycle
  refreshes the rates too. That is deliberate — one visible rate at a time.
- Fail loudly, no fallback: if a rate API is unreachable, the build fails —
  retry the deploy. Deliberate as well: the site never ships a silently stale or
  missing rate.
- The service margin IS applied on the showcase: each fetched mid is multiplied
  by `extra.rate_margin` (`0.98` ≈ +2% for the client). Mind the orientation —
  the constant multiplies the JPY-per-currency rate (fewer yen per unit → the
  client pays more of their currency); applying it to the other side would turn
  the markup into a discount. The `≈` prices are still informational, the
  invoice is authoritative.
- When the shop backend exposes its own daily service rates, point each
  currency's `url` at those endpoints, adjust the JSON path (`fx.rates.JPY`) in
  `base.html`, `index.html` and `item.html`, and REMOVE `rate_margin` — the
  shop's rates arrive pre-margined, keeping the constant would apply the margin
  twice. After the switch the showcase shows the same figure as the calculator
  and the invoice.

## Weekly cycle

Add a new lot — drop a folder into `content/items/`. The folder name is
`<model>-<auction lot number>`: folder names become URLs and must stay unique
forever, including the sold archive — a repeat model with an already-used name
fails the build with a path collision.

```
content/items/roland-jupiter-8-70101/
  index.md
  01.jpg        <- cover
  02.jpg
```

Archive sold lots — never delete them, run:

```
./sold.sh <slug> [<slug>...]
```

The script moves the bundle to `content/sold/`, shrinks the first photo to a single
480px thumbnail (ImageMagick in a throwaway docker container, nothing installed
locally), deletes the original photos, and inserts an `aliases` entry so the old
`/items/<slug>/` URL redirects to the archived page instead of turning into a 404.

Then commit and push — DigitalOcean rebuilds the site.

## SEO

- `description` in a lot's front matter is mandatory and must be unique per lot:
  it becomes the card text, the lead paragraph on the item page, the
  `<meta name="description">` / OpenGraph description, and the JSON-LD product
  description. One field feeds them all — never leave it empty.
- Item pages embed JSON-LD (schema.org `Product`) — an invisible `<script>` block
  with machine-readable name, photos, prices and availability. Search engines use
  it to show the price and stock status right in the results. Live lots are marked
  `InStock`, archived ones `SoldOut`.
- JSON-LD prices are parsed from the display strings, so keep them exactly in the
  `¥1,234,567` form — any other format breaks the machine-readable price (the page
  itself still renders fine).
- Folder names are URLs and must stay unique forever (see the weekly cycle above);
  sold lots keep their old URL alive via a redirect, so nothing ever turns into a 404.
- Canonical URLs, OpenGraph tags, `sitemap.xml` and `robots.txt` are generated
  automatically (Zola + `templates/base.html`), nothing to maintain.
- The footer links only to pages that exist; the socials
  and “Ask a question” are visual stubs waiting for real destinations. The
  shipping calculator (`/shipping/`, `templates/shipping.html`) is form-only for
  now: the example chips and “+ Add item” are stubs, the estimate shows dashes —
  the calc script fills the `data-est` slots when it lands.
- To verify a deployed item page: https://search.google.com/test/rich-results

## Local preview

No local Zola needed, docker serves it (`--base-url localhost` is required, and
`label=disable` works around SELinux on Fedora):

```
docker run --rm -d --name showroom-preview --security-opt label=disable \
  -p 1111:1111 -v "$PWD:/site" -w /site ghcr.io/getzola/zola:v0.22.1 \
  serve --interface 0.0.0.0 --port 1111 --base-url localhost
```

Open http://localhost:1111, stop with `docker stop showroom-preview`.
`zola serve` does not re-read `config.toml` — after any config change restart
the container, or every template reload fails with "variable not found".
A production-like build check: `docker build .`
