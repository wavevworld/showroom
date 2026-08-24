#!/usr/bin/env bash
# Archive lots that are no longer available at the source (sold, withdrawn,
# auction expired): move the bundle from content/items/ to content/sold/,
# shrink its photos to a single thumbnail, and keep the old URL alive
# with a redirect (front-matter alias).
#
# Usage: ./sold.sh <slug> [<slug>...]
#
# Needs docker for the thumbnail (ImageMagick runs in a container,
# nothing is installed locally).
set -euo pipefail

cd "$(dirname "$0")"

THUMB_WIDTH=480
THUMB_QUALITY=72

[ $# -ge 1 ] || { echo "usage: $0 <slug> [<slug>...]" >&2; exit 1; }

for slug in "$@"; do
  src="content/items/$slug"
  dst="content/sold/$slug"

  [ -d "$src" ] || { echo "skip $slug: $src not found" >&2; continue; }
  [ ! -e "$dst" ] || { echo "skip $slug: $dst already exists" >&2; continue; }

  # First image by name is the cover — same rule the templates use.
  cover=$(ls "$src" | grep -iE '\.(jpe?g|png|webp|avif|svg)$' | sort | head -1 || true)

  mv "$src" "$dst"

  if [ -n "$cover" ]; then
    case "$cover" in
      *.[sS][vV][gG])
        # SVG placeholders are already tiny — keep as is.
        cp "$dst/$cover" "$dst/thumb.svg"
        ;;
      *)
        # apk needs root, so the container runs as root and hands the
        # thumbnail back to the calling user afterwards.
        docker run --rm --security-opt label=disable -v "$PWD/$dst:/work" -w /work alpine:3 \
          sh -c "apk add --no-cache imagemagick imagemagick-jpeg >/dev/null \
                 && magick '$cover' -auto-orient -resize ${THUMB_WIDTH}x -quality ${THUMB_QUALITY} thumb.jpg \
                 && chown $(id -u):$(id -g) thumb.jpg"
        ;;
    esac
  fi

  # Drop the originals, keep only the text and the thumbnail.
  find "$dst" -maxdepth 1 -type f ! -name index.md ! -name 'thumb.*' -delete

  # Redirect the old live URL to the archived page.
  grep -qF "/items/$slug/" "$dst/index.md" \
    || sed -i "/^date = /a aliases = [\"/items/$slug/\"]" "$dst/index.md"

  echo "archived: $slug"
done
