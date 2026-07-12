# showroom

Micro-showcase of vintage synthesizers picked from Japanese auctions —
[music.akebono.world](https://music.akebono.world). A static [Zola](https://www.getzola.org)
site: every card links to the item's page, and from there a button leads to the live
auction lot on the main company site.

## Stack

- [Zola](https://www.getzola.org) v0.22.1 (pinned in the Dockerfile), theme
  [still](https://github.com/wjianbo/zola-theme-still) vendored in `themes/still`
  (never edited — customized only by overriding templates at the site level)
- DigitalOcean App Platform, static site built from the Dockerfile;
  push to `main` → auto build & deploy

## Layout

```
content/items/<slug>/   live lot: index.md + photos (01.jpg, 02.jpg, ...)
content/sold/<slug>/    archived lot: index.md + thumb.jpg
content/how-to.md       buying instructions page
templates/              site-level templates (override the theme)
sass/showroom.scss      showcase styles on top of the theme
sold.sh                 archives sold lots (see below)
```

A lot's `index.md` carries the prices and the auction link in `[extra]`
(`price_current`, `price_buyout`, `auction_url`). The short description lives in the
`description` front-matter field — it feeds the card, the item page, the meta/og tags
and the JSON-LD product markup; the page body is optional longer text for the item
page. Keep prices in the `¥1,234,567` form so the JSON-LD price parsing stays valid.
Photos are picked up automatically: the first image by filename is the card cover,
all images form the gallery on the item page.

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

## Local preview

No local Zola needed, docker serves it (`--base-url localhost` is required, and
`label=disable` works around SELinux on Fedora):

```
docker run --rm -d --name showroom-preview --security-opt label=disable \
  -p 1111:1111 -v "$PWD:/site" -w /site ghcr.io/getzola/zola:v0.22.1 \
  serve --interface 0.0.0.0 --port 1111 --base-url localhost
```

Open http://localhost:1111, stop with `docker stop showroom-preview`.
A production-like build check: `docker build .`
