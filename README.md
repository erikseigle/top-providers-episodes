# Top Providers Podcast – Episodes by Vertical

A static page listing every Top Providers Podcast episode by vertical, with search and filters.
`episodes.json` is refreshed hourly by a GitHub Actions workflow (`.github/workflows/update-episodes.yml`) that runs `scripts/update-episodes.mjs` against https://topproviders.com/podcast and commits only when the list changed.
