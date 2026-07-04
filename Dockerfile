# Build the static site with a pinned Zola version, then hand the
# generated `public/` directory to DigitalOcean App Platform, which
# serves it from its CDN (the final scratch stage is never run).
FROM ghcr.io/getzola/zola:v0.22.1 AS build
WORKDIR /site
COPY . .
RUN ["zola", "build"]

FROM scratch
COPY --from=build /site/public /public
